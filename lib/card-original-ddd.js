// The card file exactly as the tachograph sent it. It lives only in page memory:
// never store it, put it into telemetry or rebuild it from the parsed card.
export const cardOriginalDddCopy = Object.freeze({
  sr: {save:'Sačuvaj DDD', ready:'Originalni DDD sa kartice, bez izmena. Sačuvaj ga odmah: nestaje kad zatvoriš ili osvežiš aplikaciju. Fajl sadrži lične podatke.', missing:'Originalni DDD sa kartice može da se sačuva samo odmah posle uspešnog očitavanja. Sačuvani prikaz ga ne sadrži.',
    open:'Otvori DDD', openNote:'Izaberi ranije sačuvan DDD sa kartice vozača i pregledaj ga bez tahografa. Fajl ostaje na telefonu: aplikacija ga ne šalje i ne čuva.', opened:'Prikazan je otvoren DDD fajl, sa podacima do poslednjeg zapisa u njemu. Potpis fajla nije proveren.', close:'Zatvori fajl', invalid:'Ovaj fajl nije čitljiv DDD sa kartice vozača.', cutoff:'Podaci do poslednjeg zapisa'},
  en: {save:'Save DDD', ready:'Original DDD from the card, unchanged. Save it now: it is gone once you close or refresh the app. The file contains personal data.', missing:'The original DDD from the card can only be saved right after a successful read. The saved overview does not contain it.',
    open:'Open DDD', openNote:'Choose a previously saved driver card DDD and view it without a tachograph. The file stays on the phone: the app does not send or store it.', opened:'Showing an opened DDD file, with data up to its last record. The file signature has not been checked.', close:'Close file', invalid:'This file is not a readable driver card DDD.', cutoff:'Data up to the last record'},
  de: {save:'DDD speichern', ready:'Original-DDD von der Karte, unverändert. Jetzt speichern: Beim Schließen oder Neuladen der App geht sie verloren. Die Datei enthält personenbezogene Daten.', missing:'Die Original-DDD von der Karte kann nur direkt nach einer erfolgreichen Auslesung gespeichert werden. Die gespeicherte Übersicht enthält sie nicht.',
    open:'DDD öffnen', openNote:'Wähle eine zuvor gespeicherte DDD der Fahrerkarte und sieh sie ohne Tachograf an. Die Datei bleibt auf dem Telefon: Die App sendet und speichert sie nicht.', opened:'Geöffnete DDD-Datei mit Daten bis zum letzten Eintrag. Die Signatur der Datei wurde nicht geprüft.', close:'Datei schließen', invalid:'Diese Datei ist keine lesbare DDD einer Fahrerkarte.', cutoff:'Daten bis zum letzten Eintrag'},
  ru: {save:'Сохранить DDD', ready:'Оригинальный DDD с карты, без изменений. Сохраните сразу: он исчезнет при закрытии или обновлении приложения. Файл содержит персональные данные.', missing:'Оригинальный DDD с карты можно сохранить только сразу после успешного считывания. В сохранённом обзоре его нет.',
    open:'Открыть DDD', openNote:'Выберите ранее сохранённый DDD карты водителя и просмотрите его без тахографа. Файл остаётся на телефоне: приложение его не отправляет и не сохраняет.', opened:'Показан открытый файл DDD с данными до последней записи. Подпись файла не проверена.', close:'Закрыть файл', invalid:'Этот файл не является читаемым DDD карты водителя.', cutoff:'Данные до последней записи'},
  bg: {save:'Запази DDD', ready:'Оригинален DDD от картата, без промени. Запази го веднага: изчезва при затваряне или опресняване на приложението. Файлът съдържа лични данни.', missing:'Оригиналният DDD от картата може да се запази само веднага след успешно прочитане. Запазеният преглед не го съдържа.',
    open:'Отвори DDD', openNote:'Избери запазен DDD от картата на водача и го прегледай без тахограф. Файлът остава на телефона: приложението не го изпраща и не го запазва.', opened:'Показан е отворен DDD файл с данни до последния запис. Подписът на файла не е проверен.', close:'Затвори файла', invalid:'Този файл не е четим DDD от карта на водач.', cutoff:'Данни до последния запис'},
  ro: {save:'Salvează DDD', ready:'DDD original de pe card, nemodificat. Salvează-l acum: dispare când închizi sau reîncarci aplicația. Fișierul conține date personale.', missing:'Fișierul DDD original de pe card poate fi salvat doar imediat după o citire reușită. Rezumatul salvat nu îl conține.',
    open:'Deschide DDD', openNote:'Alege un DDD salvat anterior de pe cardul șoferului și vizualizează-l fără tahograf. Fișierul rămâne pe telefon: aplicația nu îl trimite și nu îl salvează.', opened:'Este afișat un fișier DDD deschis, cu date până la ultima înregistrare. Semnătura fișierului nu a fost verificată.', close:'Închide fișierul', invalid:'Acest fișier nu este un DDD lizibil de pe un card de șofer.', cutoff:'Date până la ultima înregistrare'},
  hu: {save:'DDD mentése', ready:'Eredeti DDD a kártyáról, változtatás nélkül. Mentse el most: az alkalmazás bezárásakor vagy frissítésekor elvész. A fájl személyes adatokat tartalmaz.', missing:'A kártya eredeti DDD-fájlja csak közvetlenül a sikeres kiolvasás után menthető. A mentett áttekintés nem tartalmazza.',
    open:'DDD megnyitása', openNote:'Válasszon egy korábban mentett járművezetői kártya DDD-fájlt, és nézze meg tachográf nélkül. A fájl a telefonon marad: az alkalmazás nem küldi el és nem tárolja.', opened:'Megnyitott DDD-fájl látható, az utolsó bejegyzésig tartó adatokkal. A fájl aláírása nincs ellenőrizve.', close:'Fájl bezárása', invalid:'Ez a fájl nem olvasható járművezetői kártya DDD.', cutoff:'Adatok az utolsó bejegyzésig'},
});

const pad = (value) => String(value).padStart(2, "0");

// Date and time only: a file name is visible to other apps, so no name or card number.
export function originalDddFileName(readAtIso) {
  const parsed = new Date(readAtIso ?? Number.NaN);
  const at = Number.isFinite(parsed.getTime()) ? parsed : new Date();
  return "TachoCommand-driver-card-" + at.getFullYear() + pad(at.getMonth() + 1) + pad(at.getDate())
    + "-" + pad(at.getHours()) + pad(at.getMinutes()) + pad(at.getSeconds()) + ".ddd";
}

export function saveOriginalDdd(payload, readAtIso) {
  if (!(payload instanceof Uint8Array) || payload.byteLength === 0) return false;
  const url = URL.createObjectURL(new Blob([payload], { type: "application/octet-stream" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = originalDddFileName(readAtIso);
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return true;
}
