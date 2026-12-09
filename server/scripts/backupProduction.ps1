function Backup-NovaTubeProduction {
param(
    [Parameter(Mandatory)][string]$ToolsBin,
    [Parameter(Mandatory)][string]$BackupDir,
    [ValidateRange(1, 65535)][int]$RestorePort = 27017
)

$ErrorActionPreference = 'Stop'
$serverDir = (Get-Location).Path
if (!(Test-Path -LiteralPath (Join-Path $serverDir 'scripts/resetUsers.js') -PathType Leaf)) {
    throw 'Buyruqni NovaTube AI server papkasidan ishga tushiring.'
}
$dump = Join-Path $ToolsBin 'mongodump.exe'
$restore = Join-Path $ToolsBin 'mongorestore.exe'
$node = (Get-Command node.exe -CommandType Application).Source
$root = (Resolve-Path -LiteralPath $BackupDir).ProviderPath
if (!(Test-Path -LiteralPath $root -PathType Container)) { throw 'Backup papkasi kerak.' }
if (!(Test-Path -LiteralPath $dump -PathType Leaf) -or !(Test-Path -LiteralPath $restore -PathType Leaf)) {
    throw 'MongoDB Database Tools bin papkasini tekshiring.'
}

$testDb = 'novatube_restore_' + [guid]::NewGuid().ToString('N')
$testUri = "mongodb://127.0.0.1:$RestorePort"
$dir = Join-Path $root $testDb
$archive = Join-Path $dir 'novatube.archive.gz'
$config = Join-Path $dir 'source.private.yml'
$utf8 = [Text.UTF8Encoding]::new($false)
$sourceUri = $null

function Invoke-BackupTool($tool, [string[]]$toolArgs) {
    $ErrorActionPreference = 'Continue'
    $PSNativeCommandUseErrorActionPreference = $false
    & $tool @toolArgs *> $null
    return $LASTEXITCODE
}

try {
    $null = Read-Host 'Yozuvlar toxtatilgan va test bazasi ajratilgan bolsa, URI ni clipboardga nusxalab Enter bosing'
    try {
        $sourceUri = ([string](Get-Clipboard -Raw)).Trim()
    } finally {
        Set-Clipboard -Value ' '
    }
    if ($sourceUri -cnotmatch '^mongodb\+srv://[^/\s@]+@newtubeai\.86wfgtu\.mongodb\.net/novatube(?:\?[^\s#]*)?$') {
        throw 'URI hosti yoki novatube baza nomi mos emas.'
    }

    $null = New-Item -ItemType Directory -Path $dir
    $quotedUri = ConvertTo-Json -InputObject $sourceUri -Compress
    try {
        [IO.File]::WriteAllText($config, "uri: $quotedUri" + [Environment]::NewLine, $utf8)
        $dumpExit = Invoke-BackupTool $dump @("--config=$config", '--db=novatube', '--gzip', "--archive=$archive")
        if ($dumpExit -ne 0 -or !(Test-Path -LiteralPath $archive -PathType Leaf)) {
            throw 'Atlas backup bajarilmadi. Ulanish va oqish huquqlarini tekshiring.'
        }
    } finally {
        $quotedUri = $null
        if (Test-Path -LiteralPath $config) { Remove-Item -LiteralPath $config }
    }

    $sha = (Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash
    [IO.File]::WriteAllText("$archive.sha256", $sha + [Environment]::NewLine, $utf8)
    Write-Output "Backup arxivi: $archive"

    $restoreArgs = @("--uri=$testUri", '--gzip', "--archive=$archive", '--nsInclude=novatube.*', '--nsFrom=novatube.*', "--nsTo=$testDb.*")
    if ((Invoke-BackupTool $restore ($restoreArgs + '--dryRun')) -ne 0) { throw 'Restore dry-run bajarilmadi.' }
    if ((Invoke-BackupTool $restore ($restoreArgs + '--stopOnError')) -ne 0) { throw 'Test bazasiga tiklash bajarilmadi. Lokal server va versiya mosligini tekshiring.' }
    if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash -ne $sha) { throw 'SHA-256 mos kelmadi.' }

    Push-Location -LiteralPath $serverDir
    try {
        $env:NOVA_BACKUP_VERIFY_SOURCE = $sourceUri
        $env:NOVA_BACKUP_VERIFY_TEST = "$testUri/$testDb"
        $verify = @'
const { isDeepStrictEqual } = require("node:util");
const { mongo: { MongoClient, BSON } } = require("mongoose");
const options = { serverSelectionTimeoutMS: 10000 };
const source = new MongoClient(process.env.NOVA_BACKUP_VERIFY_SOURCE, options);
const target = new MongoClient(process.env.NOVA_BACKUP_VERIFY_TEST, options);

async function counts(db) {
  const collections = await db.listCollections({ type: "collection" }, { nameOnly: true }).toArray();
  const names = collections.map(({ name }) => name).filter((name) => !name.startsWith("system.")).sort();
  return Promise.all(names.map(async (name) => [name, await db.collection(name).countDocuments()]));
}

async function verify() {
  const live = source.db("novatube");
  const restored = target.db();
  const users = (db) => db.collection("users").find({}).sort({ _id: 1 }).toArray();
  const [original, copies, originalCounts, restoredCounts] = await Promise.all([
    users(live), users(restored), counts(live), counts(restored)
  ]);
  const admins = copies.filter((user) => user.role === "admin");
  const pending = copies.filter((user) => user.role === "user" && user.isEmailVerified !== true);
  const sameUsers = isDeepStrictEqual(BSON.EJSON.serialize(original), BSON.EJSON.serialize(copies));
  if (!isDeepStrictEqual(originalCounts, restoredCounts) || !sameUsers || copies.length !== 6 ||
      pending.length !== 5 || admins.length !== 1 || !/^\$2[aby]\$/.test(admins[0].password || "")) {
    console.error("Backup tekshiruvi: yozuvlar yoki kutilgan hisoblar soni mos kelmadi.");
    process.exitCode = 1;
    return;
  }
  console.log(JSON.stringify({ event: "production_backup_verified", restoreDatabase: restored.databaseName,
    collections: restoredCounts.length, unverifiedOrdinary: pending.length, administrators: admins.length,
    allUserDocumentsMatch: true, adminPasswordHashMatches: true }));
}

verify().catch(() => {
  console.error("Backup tekshiruvi: MongoDB yozuvlarini solishtirib bolmadi.");
  process.exitCode = 1;
}).finally(() => Promise.allSettled([source.close(), target.close()]));
'@
        $verify | & $node -
        if ($LASTEXITCODE -ne 0) { throw 'Backup tasdiqlanmadi. Resetga otmang.' }
    } finally {
        Remove-Item Env:NOVA_BACKUP_VERIFY_SOURCE -ErrorAction SilentlyContinue
        Remove-Item Env:NOVA_BACKUP_VERIFY_TEST -ErrorAction SilentlyContinue
        Pop-Location
    }
    Write-Output "SHA-256: $sha"
} finally {
    $sourceUri = $null
}
}
