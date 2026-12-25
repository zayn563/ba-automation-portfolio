const result =
  $("Compare CRM Snapshots").first().json;

return [{
  json: {
    run_id: result.run_id,
    report_json: result.report_json,
    resolution_markdown:
      result.resolution_markdown
  }
}];