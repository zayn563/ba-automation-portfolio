const runId = String($execution.id ?? "");

if (!runId) {
  throw new Error("Execution ID is required.");
}

return [{
  json: {
    read_run_id: runId,
    read_started_at: new Date().toISOString()
  }
}];