// commonEvents holds the names of event codes 01 to 0F, in order.
// Wording for the card lists. Event names follow the EventFaultType table of Annex 1C;
// anything outside the common driver-card events shows a general name plus its code.
const KEYS = ["title", "vehicles", "places", "conditions", "events", "faults", "controls", "positions", "borders", "loads",
  "begin", "end", "ferry-begin", "ferry-end", "out-begin", "out-end", "load", "unload", "both",
  "card", "vu", "print", "display", "calibration", "control", "none", "absent", "unreadable", "older", "note", "noPosition",
  "event", "security", "recorderFault", "cardFault", "code"];
const build = (words, events) => Object.freeze({
  ...Object.fromEntries(KEYS.map((key, index) => [key, words[index]])),
  commonEvents: Object.freeze(events),
});

export const cardRecordsCopy = Object.freeze({
  sr: build(["Ostali podaci sa kartice", "Vozila", "Početak i kraj rada", "Trajekt/voz i „OUT“", "Događaji", "Kvarovi", "Kontrole", "GPS mesta tokom vožnje", "Prelasci granice", "Utovar i istovar",
    "Početak rada", "Kraj rada", "Trajekt/voz: početak", "Trajekt/voz: kraj", "OUT: početak", "OUT: kraj", "Utovar", "Istovar", "Utovar i istovar",
    "kartica preuzeta", "podaci tahografa preuzeti", "štampa", "pregled na ekranu", "provera kalibracije", "Kontrola", "Nema zapisa", "Ova kartica nema ovaj deo", "Deo zapisa nije bilo moguće pročitati.",
    "Ovaj sačuvani pregled je iz starije verzije i nema ove podatke. Očitaj karticu ponovo.", "Podaci su onakvi kakvi su upisani na kartici. Događaj ili kvar sam po sebi nije dokaz prekršaja.", "Bez GPS mesta",
    "Događaj", "Bezbednosni događaj", "Kvar tahografa", "Kvar kartice", "kod"],
  ["Ubačena nevažeća kartica", "Sukob kartica", "Preklapanje vremena", "Vožnja bez odgovarajuće kartice", "Kartica ubačena tokom vožnje", "Prethodna sesija nije pravilno zatvorena", "Prekoračenje brzine", "Prekid napajanja", "Greška podataka o kretanju", "Neslaganje podataka o kretanju vozila", "Neslaganje vremena sa GPS-om", "Greška daljinske komunikacije", "Nema GPS položaja", "Greška veze sa spoljnim GPS-om", "Nepravilnost GPS signala"]),
  en: build(["Other data on the card", "Vehicles", "Start and end of work", "Ferry/train and OUT", "Events", "Faults", "Controls", "GPS places while driving", "Border crossings", "Loading and unloading",
    "Start of work", "End of work", "Ferry/train: start", "Ferry/train: end", "OUT: start", "OUT: end", "Loading", "Unloading", "Loading and unloading",
    "card downloaded", "tachograph data downloaded", "printing", "display check", "calibration check", "Control", "No records", "This card does not have this section", "Some records could not be read.",
    "This saved overview is from an older version and does not have this data. Read the card again.", "The data is shown as recorded on the card. An event or fault alone does not prove an infringement.", "No GPS place",
    "Event", "Security event", "Tachograph fault", "Card fault", "code"],
  ["Invalid card inserted", "Card conflict", "Time overlap", "Driving without an appropriate card", "Card inserted while driving", "Last session not closed correctly", "Over-speeding", "Power supply interruption", "Motion data error", "Vehicle motion conflict", "Time conflict with GPS", "Remote communication error", "No GPS position", "External GPS communication error", "GPS anomaly"]),
  de: build(["Weitere Daten auf der Karte", "Fahrzeuge", "Arbeitsbeginn und -ende", "Fähre/Zug und OUT", "Ereignisse", "Störungen", "Kontrollen", "GPS-Orte während der Fahrt", "Grenzübertritte", "Be- und Entladen",
    "Arbeitsbeginn", "Arbeitsende", "Fähre/Zug: Beginn", "Fähre/Zug: Ende", "OUT: Beginn", "OUT: Ende", "Beladen", "Entladen", "Be- und Entladen",
    "Karte heruntergeladen", "Tachografendaten heruntergeladen", "Ausdruck", "Anzeige geprüft", "Kalibrierung geprüft", "Kontrolle", "Keine Einträge", "Diese Karte hat diesen Bereich nicht", "Einige Einträge konnten nicht gelesen werden.",
    "Diese gespeicherte Übersicht stammt aus einer älteren Version und enthält diese Daten nicht. Karte erneut auslesen.", "Die Daten werden so gezeigt, wie sie auf der Karte stehen. Ein Ereignis oder eine Störung allein beweist keinen Verstoß.", "Kein GPS-Ort",
    "Ereignis", "Sicherheitsereignis", "Tachografenstörung", "Kartenstörung", "Code"],
  ["Ungültige Karte eingesteckt", "Kartenkonflikt", "Zeitüberlappung", "Fahren ohne geeignete Karte", "Karte während der Fahrt eingesteckt", "Letzter Vorgang nicht korrekt abgeschlossen", "Geschwindigkeitsüberschreitung", "Unterbrechung der Stromversorgung", "Weg-/Geschwindigkeitsdatenfehler", "Konflikt bei Fahrzeugbewegung", "Zeitkonflikt mit GPS", "Fehler der Fernkommunikation", "Keine GPS-Position", "Kommunikationsfehler externes GPS", "GPS-Anomalie"]),
  ru: build(["Другие данные карты", "Транспортные средства", "Начало и конец работы", "Паром/поезд и OUT", "События", "Неисправности", "Проверки", "GPS-места во время вождения", "Пересечения границы", "Погрузка и разгрузка",
    "Начало работы", "Конец работы", "Паром/поезд: начало", "Паром/поезд: конец", "OUT: начало", "OUT: конец", "Погрузка", "Разгрузка", "Погрузка и разгрузка",
    "карта скачана", "данные тахографа скачаны", "печать", "просмотр на экране", "проверка калибровки", "Проверка", "Нет записей", "На этой карте нет этого раздела", "Часть записей не удалось прочитать.",
    "Этот сохранённый обзор из старой версии и не содержит этих данных. Считайте карту снова.", "Данные показаны так, как записаны на карте. Само по себе событие или неисправность не доказывает нарушение.", "Без GPS-места",
    "Событие", "Событие безопасности", "Неисправность тахографа", "Неисправность карты", "код"],
  ["Вставлена недействительная карта", "Конфликт карт", "Наложение времени", "Вождение без надлежащей карты", "Карта вставлена во время движения", "Предыдущий сеанс закрыт неправильно", "Превышение скорости", "Прерывание питания", "Ошибка данных о движении", "Несоответствие данных о движении", "Несоответствие времени GPS", "Ошибка удалённой связи", "Нет GPS-позиции", "Ошибка связи с внешним GPS", "Аномалия GPS"]),
  bg: build(["Други данни от картата", "Превозни средства", "Начало и край на работа", "Ферибот/влак и OUT", "Събития", "Неизправности", "Проверки", "GPS места по време на управление", "Преминавания на граница", "Товарене и разтоварване",
    "Начало на работа", "Край на работа", "Ферибот/влак: начало", "Ферибот/влак: край", "OUT: начало", "OUT: край", "Товарене", "Разтоварване", "Товарене и разтоварване",
    "картата е изтеглена", "данните на тахографа са изтеглени", "разпечатка", "преглед на екрана", "проверка на калибрирането", "Проверка", "Няма записи", "Тази карта няма този раздел", "Част от записите не можаха да бъдат прочетени.",
    "Този запазен преглед е от по-стара версия и няма тези данни. Прочети картата отново.", "Данните са показани така, както са записани на картата. Събитие или неизправност само по себе си не доказва нарушение.", "Без GPS място",
    "Събитие", "Събитие по сигурността", "Неизправност на тахографа", "Неизправност на картата", "код"],
  ["Поставена невалидна карта", "Конфликт на карти", "Припокриване на времето", "Управление без подходяща карта", "Карта, поставена по време на движение", "Предишната сесия не е затворена правилно", "Превишена скорост", "Прекъсване на захранването", "Грешка в данните за движение", "Несъответствие в движението", "Несъответствие на времето с GPS", "Грешка в дистанционната връзка", "Няма GPS позиция", "Грешка във връзката с външен GPS", "Аномалия на GPS"]),
  ro: build(["Alte date de pe card", "Vehicule", "Începutul și sfârșitul lucrului", "Feribot/tren și OUT", "Evenimente", "Defecțiuni", "Controale", "Locuri GPS în timpul conducerii", "Treceri de frontieră", "Încărcare și descărcare",
    "Început lucru", "Sfârșit lucru", "Feribot/tren: început", "Feribot/tren: sfârșit", "OUT: început", "OUT: sfârșit", "Încărcare", "Descărcare", "Încărcare și descărcare",
    "card descărcat", "datele tahografului descărcate", "tipărire", "verificare pe ecran", "verificarea calibrării", "Control", "Nicio înregistrare", "Acest card nu are această secțiune", "Unele înregistrări nu au putut fi citite.",
    "Acest rezumat salvat este dintr-o versiune mai veche și nu are aceste date. Citește cardul din nou.", "Datele sunt afișate așa cum sunt înregistrate pe card. Un eveniment sau o defecțiune nu dovedește singură o încălcare.", "Fără loc GPS",
    "Eveniment", "Eveniment de securitate", "Defecțiune tahograf", "Defecțiune card", "cod"],
  ["Card nevalid introdus", "Conflict de carduri", "Suprapunere de timp", "Conducere fără card adecvat", "Card introdus în timpul conducerii", "Ultima sesiune nu a fost închisă corect", "Depășirea vitezei", "Întreruperea alimentării", "Eroare a datelor de mișcare", "Conflict privind mișcarea vehiculului", "Conflict de timp cu GPS", "Eroare de comunicare la distanță", "Fără poziție GPS", "Eroare de comunicare cu GPS extern", "Anomalie GPS"]),
  hu: build(["További adatok a kártyáról", "Járművek", "Munka kezdete és vége", "Komp/vonat és OUT", "Események", "Hibák", "Ellenőrzések", "GPS-helyek vezetés közben", "Határátlépések", "Be- és kirakodás",
    "Munka kezdete", "Munka vége", "Komp/vonat: kezdete", "Komp/vonat: vége", "OUT: kezdete", "OUT: vége", "Berakodás", "Kirakodás", "Be- és kirakodás",
    "kártya letöltve", "tachográfadatok letöltve", "nyomtatás", "kijelző ellenőrzése", "kalibrálás ellenőrzése", "Ellenőrzés", "Nincs bejegyzés", "Ezen a kártyán nincs ilyen rész", "Néhány bejegyzés nem volt olvasható.",
    "Ez a mentett áttekintés régebbi verzióból származik, és nem tartalmazza ezeket az adatokat. Olvassa ki újra a kártyát.", "Az adatok úgy jelennek meg, ahogy a kártyán szerepelnek. Egy esemény vagy hiba önmagában nem bizonyít szabálysértést.", "Nincs GPS-hely",
    "Esemény", "Biztonsági esemény", "Tachográfhiba", "Kártyahiba", "kód"],
  ["Érvénytelen kártya behelyezve", "Kártyaütközés", "Időátfedés", "Vezetés megfelelő kártya nélkül", "Kártya behelyezése vezetés közben", "Az utolsó munkamenet nem lett megfelelően lezárva", "Sebességtúllépés", "Áramellátás megszakadása", "Mozgásadat-hiba", "Járműmozgás eltérése", "Időeltérés a GPS-hez képest", "Távoli kommunikációs hiba", "Nincs GPS-pozíció", "Külső GPS kommunikációs hibája", "GPS-rendellenesség"]),
});

export function cardEventLabel(copy, code) {
  const name = code >= 1 && code <= copy.commonEvents.length ? copy.commonEvents[code - 1]
    : code >= 0x10 && code < 0x30 ? copy.security
      : code >= 0x30 && code < 0x40 ? copy.recorderFault
        : code >= 0x40 && code < 0x50 ? copy.cardFault : copy.event;
  return `${name} (${copy.code} ${code.toString(16).padStart(2, "0").toUpperCase()})`;
}
