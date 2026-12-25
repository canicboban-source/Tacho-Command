// Parser-specific failure taxonomy. Do not retain free-form exceptions or card bytes.
export function classifyCardParserFailure(error) {
  const message = error instanceof Error ? error.message : "";
  if (/^(Truncated DDD TLV|Reserved DDD TLV)/.test(message)) return "parser_tlv_invalid";
  if (message === "Driver_Activity_Data TLV not found") return "parser_activity_missing";
  if (/^(Circular |Activity pointer|Oldest record|Broken previous-record-length chain|Invalid daily activity record length)/.test(message)) {
    return "parser_circular_invalid";
  }
  if (/^(Daily activity record |Activity minute outside|Duplicate or non-monotonic activity minute|Invalid activity |Driver activity block too short)/.test(message)) {
    return "parser_activity_invalid";
  }
  return "parser_rejected";
}
