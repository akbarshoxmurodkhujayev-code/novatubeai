const { execFile } = require("node:child_process");
const { createHash, randomUUID } = require("node:crypto");
const { createReadStream } = require("node:fs");
const path = require("node:path");
const { promisify } = require("node:util");
const { createInterface } = require("node:readline/promises");
const { parseArgs } = require("node:util");
const { mongo: { MongoClient, BSON, MongoServerError } } = require("mongoose");
const User = require("../src/models/User");
const relatedModels = [
  require("../src/models/AIConversation"),
  require("../src/models/AIMemory"),
  require("../src/models/AIWorkspaceItem"),
  require("../src/models/Subscription"),
  require("../src/models/Comment"),
  require("../src/models/Like")
];
const { AVATAR_PATH } = require("../src/services/avatarStorage");

const usersName = User.collection.name;
const relatedNames = relatedModels.map((model) => model.collection.name);
const pendingUser = { $expr: { $and: [{ $eq: ["$role", "user"] }, { $eq: ["$isEmailVerified", false] }] } };
const expectedCount = 5;
const exec = promisify(execFile);
const collation = { locale: "simple" };

class ResetError extends Error {}

function parseOptions(args) {
  try {
    return parseArgs({ args, options: {
      host: { type: "string" },
      database: { type: "string" },
      execute: { type: "boolean" },
      backup: { type: "string" },
      sha256: { type: "string" },
      "tools-bin": { type: "string" }
    } }).values;
  } catch {
    throw new ResetError("Buyruq argumentlari xato. README’dagi reset ko‘rsatmasiga qarang.");
  }
}

function checkedTarget(uri, { host, database }) {
  const match = /^mongodb(?:\+srv)?:\/\/(?:[^/?#@]+@)?([a-z0-9.:[\],-]+)\/([^/?#]+)(?:\?[^#]*)?$/i.exec(uri || "");
  if (!match || !host || !database) {
    throw new ResetError("RESET_MONGO_URI, --host va --database kerak. URI ichida ham baza nomi ko‘rsatilishi shart.");
  }
  let selected;
  try {
    selected = decodeURIComponent(match[2]);
  } catch {
    throw new ResetError("URI ichidagi baza nomi yaroqsiz.");
  }
  if (match[1].toLowerCase() !== host.toLowerCase() || selected !== database || /^(admin|config|local)$/i.test(database)) {
    throw new ResetError("URI’dagi host va ilova bazasi buyruqdagi qiymatlarga mos kelishi kerak.");
  }
  return { host: match[1], database: selected };
}

async function checkBackup(file, expectedSha) {
  if (!file || !/^[a-f\d]{64}$/i.test(expectedSha || "")) {
    throw new ResetError("--backup va tasdiqlangan --sha256 qiymati kerak.");
  }
  const hash = createHash("sha256");
  try {
    for await (const chunk of createReadStream(file)) hash.update(chunk);
  } catch {
    throw new ResetError("Backup arxivini o‘qib bo‘lmadi.");
  }
  if (hash.digest("hex") !== expectedSha.toLowerCase()) throw new ResetError("Backup SHA-256 qiymati mos kelmadi.");
}

async function readBackupSnapshot({ backup, sha256, "tools-bin": toolsBin }, database) {
  await checkBackup(backup, sha256);
  if (!toolsBin) throw new ResetError("MongoDB Database Tools joylashgan --tools-bin papkasi kerak.");
  const uri = "mongodb://127.0.0.1:27017";
  const restoreName = "nova_reset_verify_" + randomUUID().replaceAll("-", "");
  const local = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
  const restored = local.db(restoreName);
  const source = database + "." + usersName;
  const copy = restored.collection("archive_account_verification");
  let cleanup = false;
  try {
    if ((await restored.listCollections({}, { nameOnly: true }).toArray()).length) {
      throw new ResetError("Ajratilgan lokal tekshiruv bazasi bo‘sh emas.");
    }
    cleanup = true;
    await exec(path.join(toolsBin, "mongorestore.exe"), [
      "--uri=" + uri, "--gzip", "--archive=" + backup, "--nsInclude=" + source,
      "--nsFrom=" + source, "--nsTo=" + restoreName + "." + copy.collectionName, "--stopOnError"
    ], { windowsHide: true, timeout: 120_000 });
    await checkBackup(backup, sha256);
    const snapshot = await accountSnapshot(copy);
    assertExpectedAccounts(snapshot);
    return snapshot;
  } catch (error) {
    if (error instanceof ResetError) throw error;
    throw new ResetError("Tasdiqlangan arxivni ajratilgan lokal MongoDB’da tekshirib bo‘lmadi.");
  } finally {
    try {
      if (cleanup) {
        await copy.drop().catch((error) => {
          if (error.code !== 26) throw error;
        });
      }
    } finally {
      await local.close();
    }
  }
}

async function accountSnapshot(users, session) {
  const counts = { ordinary: 0, unverified: 0, unverifiedOrdinary: 0, administrators: 0, otherRoles: 0, avatarReferences: 0 };
  const documents = createHash("sha256");
  const admins = createHash("sha256");
  const ids = [];
  const cursor = users.find({}, { session, collation, raw: true }).sort({ _id: 1 });
  for await (const raw of cursor) {
    const user = BSON.deserialize(raw);
    documents.update(raw);
    if (user.isEmailVerified !== true) counts.unverified++;
    if (user.role === "user") {
      counts.ordinary++;
      if (user.isEmailVerified !== true) counts.unverifiedOrdinary++;
      if (typeof user.avatar === "string" && user.avatar.includes(AVATAR_PATH)) counts.avatarReferences++;
      if (user.isEmailVerified === false) ids.push(user._id);
    } else if (user.role === "admin") {
      counts.administrators++;
      admins.update(raw);
    } else {
      counts.otherRoles++;
    }
  }
  return { counts, ids, fingerprint: documents.digest("hex"), adminFingerprint: admins.digest("hex") };
}

function assertExpectedAccounts({ counts, ids }) {
  if (counts.ordinary !== expectedCount || ids.length !== expectedCount || counts.administrators !== 1 ||
      counts.otherRoles !== 0 || ids.some((id) => !(id instanceof BSON.ObjectId))) {
    throw new ResetError("Kutilgan 5 ta tasdiqlanmagan oddiy hisob va 1 ta admin tarkibi mos kelmadi.");
  }
}

function compareBackup(current, backup) {
  assertExpectedAccounts(current);
  if (current.fingerprint !== backup.fingerprint ||
      !current.ids.every((id, index) => id.equals(backup.ids[index]))) {
    throw new ResetError("Joriy hisob identifikatorlari yoki yozuvlari tasdiqlangan backup bilan mos emas.");
  }
}

function verifyRemaining(current, backup) {
  if (current.counts.ordinary !== 0 || current.counts.administrators !== 1 ||
      current.counts.otherRoles !== 0 || current.adminFingerprint !== backup.adminFingerprint) {
    throw new ResetError("Resetdan keyingi hisoblar yoki admin yozuvi kutilgan holatga mos kelmadi.");
  }
}

async function orphanReport(db, name) {
  const [counts] = await db.collection(name).aggregate([
    { $lookup: {
      from: usersName, localField: "user", foreignField: "_id", as: "owners",
      pipeline: [{ $project: { _id: 0, ordinary: pendingUser.$expr } }]
    } },
    { $group: {
      _id: null,
      potential: { $sum: { $cond: [{ $in: [true, "$owners.ordinary"] }, 1, 0] } },
      existing: { $sum: { $cond: [{ $eq: [{ $size: "$owners" }, 0] }, 1, 0] } }
    } }
  ], { collation }).toArray();
  return { collection: name, potentialOrphans: counts?.potential ?? 0, existingOrphans: counts?.existing ?? 0 };
}

async function deleteOrdinaryUsers(client, users, backup) {
  return client.withSession((session) => session.withTransaction(async () => {
    compareBackup(await accountSnapshot(users, session), backup);
    const result = await users.deleteMany({ ...pendingUser, _id: { $in: backup.ids } }, { session, collation });
    if (result.deletedCount !== expectedCount) {
      throw new ResetError("O‘chirilgan hisoblar soni tasdiqlangan songa mos kelmadi. Tranzaksiya bekor qilindi.");
    }
    verifyRemaining(await accountSnapshot(users, session), backup);
    return result.deletedCount;
  }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" }, readPreference: "primary" }));
}

async function confirmReset(target, count) {
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  const phrase = ["OCHIRISH", target.host + "/" + target.database, count].join(" ");
  try {
    console.info("Zaxira tiklash sinovidan o‘tgan va yozuvlar to‘xtatilgan bo‘lsa, ekrandagi satrni aynan kiriting.");
    console.info(phrase);
    if (await terminal.question("> ") !== phrase) throw new ResetError("Tasdiq mos kelmadi. O‘chirish bekor qilindi.");
  } finally {
    terminal.close();
  }
}

async function run(args, uri) {
  const options = parseOptions(args);
  const target = checkedTarget(uri, options);
  if (options.execute && (!process.stdin.isTTY || !process.stdout.isTTY)) {
    throw new ResetError("O‘chirish uchun interaktiv terminal kerak.");
  }
  const verifyBackup = options.execute || options.backup || options.sha256 || options["tools-bin"];
  const backup = verifyBackup ? await readBackupSnapshot(options, target.database) : null;

  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10_000, readPreference: "primary" });
  try {
    const db = client.db();
    if (db.databaseName !== target.database) throw new ResetError("Drayver tanlagan baza mos kelmadi.");
    console.info(JSON.stringify({ event: "reset_target", mode: options.execute ? "execute" : "dry-run", ...target, collection: usersName }));
    await client.connect();

    const collections = await db.listCollections({}, { nameOnly: true }).toArray();
    const existingNames = new Set(collections.map(({ name }) => name));
    if (!existingNames.has(usersName)) throw new ResetError("Tasdiqlangan bazada foydalanuvchilar kolleksiyasi topilmadi.");
    const users = db.collection(usersName);
    const reviewed = await accountSnapshot(users);
    const related = await Promise.all(relatedNames.map((name) => orphanReport(db, name)));
    const indexes = await users.indexes();
    const uniqueDisplayNameIndexes = indexes
      .filter(({ key, unique }) => unique && Object.keys(key).length === 1 && Object.hasOwn(key, "name"))
      .map(({ name }) => name);
    const otherCollections = [...existingNames].filter((name) => name !== usersName && !relatedNames.includes(name));
    console.info(JSON.stringify({ event: "reset_preview", ...reviewed.counts, related, uniqueDisplayNameIndexes, otherCollections }));

    if (!backup) return;
    compareBackup(reviewed, backup);
    if (related.some(({ potentialOrphans }) => potentialOrphans > 0)) {
      throw new ResetError("Bog‘langan yangi yozuvlar topildi. Reset bekor qilindi.");
    }
    console.info(JSON.stringify({ event: "reset_backup_verified", sha256Matches: true, userIdsMatch: true,
      userDocumentsMatch: true, candidates: expectedCount, administrators: 1 }));
    if (!options.execute) return;

    await confirmReset(target, expectedCount);
    await checkBackup(options.backup, options.sha256);
    const deleted = await deleteOrdinaryUsers(client, users, backup);
    const remaining = await accountSnapshot(users);
    verifyRemaining(remaining, backup);
    console.info(JSON.stringify({ event: "reset_completed", deleted, ordinary: remaining.counts.ordinary,
      administrators: remaining.counts.administrators, adminUnchanged: true }));
  } finally {
    await client.close();
  }
}

if (require.main === module) {
  run(process.argv.slice(2), process.env.RESET_MONGO_URI).catch((error) => {
    const message = error instanceof ResetError ? error.message
      : "Reset muvaffaqiyatli yakunlangani tasdiqlanmadi. Qayta urinishdan oldin dry-run bilan holatni tekshiring.";
    const code = error instanceof MongoServerError && Number.isInteger(error.code) ? error.code : undefined;
    console.error(JSON.stringify({ event: "reset_failed", message, code }));
    process.exitCode = 1;
  });
}

module.exports = { accountSnapshot, checkBackup, checkedTarget, compareBackup, deleteOrdinaryUsers, readBackupSnapshot };
