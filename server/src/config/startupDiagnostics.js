const { performance } = require("node:perf_hooks");

class StartupError extends Error {
  constructor(reason, variable) {
    super(reason);
    this.reason = reason;
    this.variable = variable;
  }
}

const driverReasons = new Map([
  [13, "mongodb_permission_denied"],
  [18, "mongodb_authentication_failed"],
  [85, "mongodb_index_options_conflict"],
  [86, "mongodb_index_key_conflict"],
  [11000, "mongodb_duplicate_key"],
  [121, "mongodb_document_validation_failed"],
  ["ENOTFOUND", "dns_name_not_found"],
  ["EAI_AGAIN", "dns_lookup_timed_out"],
  ["ENODATA", "dns_record_missing"],
  ["ECONNREFUSED", "network_connection_refused"],
  ["ECONNRESET", "network_connection_reset"],
  ["ETIMEDOUT", "network_connection_timed_out"],
  ["CERT_HAS_EXPIRED", "mongodb_tls_certificate_expired"],
  ["UNABLE_TO_VERIFY_LEAF_SIGNATURE", "mongodb_tls_certificate_untrusted"],
  ["EADDRINUSE", "http_port_in_use"],
  ["EACCES", "http_bind_permission_denied"],
  ["EADDRNOTAVAIL", "http_bind_address_unavailable"],
  ["MODULE_NOT_FOUND", "startup_dependency_missing"]
]);

const driverTypes = new Map([
  ["MongoParseError", "mongodb_uri_invalid"],
  ["MongoServerSelectionError", "mongodb_server_selection_failed"],
  ["MongooseServerSelectionError", "mongodb_server_selection_failed"],
  ["MongoNetworkTimeoutError", "network_connection_timed_out"],
  ["MongoNetworkError", "mongodb_network_error"],
  ["ValidationError", "admin_record_validation_failed"]
]);

function describeStartupError(error) {
  if (error instanceof StartupError) return { reason: error.reason, variable: error.variable };

  const pending = [error];
  const seen = new Set();
  let classification;
  for (const current of pending) {
    if (!current || seen.has(current)) continue;
    seen.add(current);
    const code = current.code;
    if (driverReasons.has(code)) return { reason: driverReasons.get(code), code };
    if (code === 8000) {
      const message = current.message || "";
      if (/not authori[sz]ed|unauthori[sz]ed|permission denied/i.test(message)) {
        return { reason: "mongodb_permission_denied", code };
      }
      if (/authenticat|bad auth/i.test(message)) return { reason: "mongodb_authentication_failed", code };
      return { reason: "mongodb_atlas_command_failed", code };
    }

    const reason = driverTypes.get(current.name);
    if (reason) classification = { reason };
    pending.push(current.cause);
    for (const server of current.reason?.servers?.values?.() || []) pending.push(server.error);
  }

  return classification || { reason: "unexpected_startup_error" };
}

function startupLog(event, stage, details = {}) {
  const line = JSON.stringify({ event, stage, ...details });
  if (event === "server_start_failed") console.error(line);
  else console.info(line);
}

async function runStartupStage(stage, task, successDetails = () => ({})) {
  const start = performance.now();
  startupLog("server_start_stage_started", stage);
  try {
    const result = await task();
    startupLog("server_start_stage_completed", stage, {
      durationMs: Math.round(performance.now() - start),
      ...successDetails(result)
    });
    return result;
  } catch (error) {
    startupLog("server_start_failed", stage, {
      durationMs: Math.round(performance.now() - start),
      ...describeStartupError(error)
    });
    throw error;
  }
}

module.exports = { StartupError, describeStartupError, runStartupStage, startupLog };
