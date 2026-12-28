// Stable support taxonomy. Codes describe observed technical signals, not a proven physical cause.
export function diagnosticForAttempt({ kind, status, phase, errorCode, details }) {
  if (status === "partial") return { code: "001", label: "Povezan · delimični LIVE podaci" };
  if (status === "complete") return { code: "000", label: kind === "card" ? "Kartica očitana i obrađena" : "LIVE očitavanje završeno" };
  if (status === "cancelled") return { code: "032", label: "Očitavanje je otkazano u aplikaciji" };
  const byError = {
    packet_idle_timeout: ["015", "Očitavanje prekinuto: 60 s bez novog paketa"],
    disconnected: ["016", "Bluetooth veza prekinuta"],
    peer_closed: ["017", "Tahograf zatvorio prenos"],
    first_packet_timeout: ["018", "Prvi paket nije stigao u roku od 90 s"],
    packet_sequence_error: ["019", "Pogrešan redosled paketa"],
    invalid_fragment: ["019", "Neispravan fragment paketa"],
    credit_write_failed: ["020", "Upis potvrde protoka nije uspeo"],
    credits_timeout: ["020", "Potvrda protoka nije stigla"],
    gatt_write_timeout: ["020", "Bluetooth upis nije završen na vreme"],
    // Transport-layer fallback is a known category, but not proof of the physical cause.
    transport_error: ["037", "Transportna greška; precizan uzrok nije utvrđen"],
    chooser_cancelled: ["022", "Izbor uređaja je otkazan"],
    bluetooth_unavailable: ["023", "Bluetooth nije dostupan u pregledaču"],
    service_missing: ["024", "Potreban servis nije pronađen"],
    characteristic_missing: ["024", "Potrebna karakteristika nije pronađena"],
    gatt_connect_failed: ["025", "Povezivanje sa uređajem nije uspelo"],
    negative_response: ["026", "Tahograf je odbio zahtev"],
    payload_invalid: ["027", "Preuzeti sadržaj nije validan"],
    parser_rejected: ["027", "Parser ili normalizacija nisu prihvatili sadržaj kartice"],
    parser_tlv_invalid: ["039", "Neispravna struktura TLV zapisa kartice"],
    parser_activity_missing: ["040", "Nedostaje obavezan zapis aktivnosti"],
    parser_circular_invalid: ["041", "Neispravan kružni zapis aktivnosti kartice"],
    parser_activity_invalid: ["042", "Neispravan dnevni zapis aktivnosti kartice"],
    card_result_rejected: ["038", "Rezultat obrade nije prihvaćen ili nije potpun"],
    storage_error: ["028", "Čuvanje na telefonu nije uspelo"],
    read_timeout: ["029", "Odgovor nije stigao na vreme"],
    response_timeout: ["029", "Odgovor nije stigao na vreme"],
    tester_present_timeout: ["029", "Potvrda dijagnostičke sesije nije stigla"],
    live_idle_timeout: ["030", "LIVE zahtev nije završen pre očitavanja kartice"],
    live_close_timeout: ["031", "Zatvaranje LIVE veze nije završeno na vreme"],
    live_close_failed: ["031", "Zatvaranje LIVE veze nije uspelo"],
    live_unavailable: ["033", "LIVE uređaj nije dostupan za pripremu očitavanja"],
    stationary_not_confirmed: ["034", "Mirovanje vozila nije potvrđeno; očitavanje nije pokrenuto"],
    stationary_response_unconfirmed: ["035", "Odgovor o brzini nije potvrđen; očitavanje nije pokrenuto"],
    stationary_response_nonzero: ["036", "Odgovor tahografa pokazuje brzinu iznad nule; očitavanje nije pokrenuto"],
  };
  if (errorCode && errorCode !== "unknown" && byError[errorCode]) {
    const [code, label] = byError[errorCode];
    return { code, label };
  }
  if (status === "failed" && kind === "live" && phase === "bluetooth") {
    return { code: "021", label: "Povezivanje nije uspelo; tačan uzrok nije zabeležen" };
  }
  if (status === "failed") return { code: "099", label: "Greška; tačan uzrok nije utvrđen" };
  if (status === "no_terminal_event" && details?.pageClosed) return { code: "043", label: "Stranica je zatvorena pre kraja očitavanja" };
  if (status === "no_terminal_event" && details?.hiddenCount > 0) return { code: "044", label: "Aplikacija je otišla u pozadinu; kraj nije zabeležen" };
  return { code: "—", label: status === "in_progress" ? "Pokušaj je u toku" : status === "transfer_complete" ? "Prenos završen; obrada nije potvrđena" : "Nema završnog događaja" };
}
