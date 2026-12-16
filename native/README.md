# Pärnjõe Jaht: telefoni testversioon

Esimene test on mõlemas telefonis **jahikoodiga vaates**. Kui kasutaja vajutab „Jaga asukohta” ja annab telefonis loa, saadab äpp värske GPS-punkti sama jahi osalejatele ka lukus ekraaniga. Tavabrauseri käitumine ei muutu. Tootmisandmebaasi, külaliste õigusi ega veebilehe avaldamist ei muudeta.

- Androidis annab jagamisest märku püsiv teavitus, millelt saab jagamise peatada. iPhone'is kasutab äpp süsteemi asukohanäidikut.
- Uusi punkte ei saadeta pärast peatamist, koodi aegumist või äpi sunniviisilist lõpetamist. Offline-punkte tagantjärele ei saadeta.
- Suletud või pausil jahi andmeid server ei aktsepteeri. Kui peatamise teadet ei õnnestu saata, aegub viimane külalise asukoht kaardil umbes 30 sekundiga.
- Sisse loginud liikme enda saatmisrežiim pole selle testi osa; liikme vaade võib olla testi vastuvõtja.

## Ehitamine ja päris telefoni katse

Node 22; Android JDK 21 ja SDK 35; iPhone'i jaoks Mac ja Xcode.
Puhtas koopias: `npm ci` ja `bash native/prepare.sh android` või `bash native/prepare.sh ios`. Need tekitavad kohalikud Capacitori projektid. Androidis `cd android && ./gradlew assembleDebug`. iOS-is ava `ios/App/App.xcodeproj`; päris seadmele paigaldamiseks vali Xcode'is oma allkirjastamise tiim. CI iOS-i simulaatoriehitus ei ole iPhone'ile paigaldatav.

Katses kasuta eraldi proovijahti ja kahte teadlikku testijat. Üks vaatab sama jahi kaarti, teine vajutab „Jaga asukohta”, lukustab ekraani ja kõnnib paar minutit. Vaata, kas GPS-punkt ning selle värskus muutuvad kogu katse vältel. Korda vahetatud rollides Androidi ja iPhone'iga. Proovi lisaks keeldumist, katkestatud võrku, käsitsi peatamist, jahi lõppu ning äpi sunniviisilist lõpetamist. Veendu, et vana punkt ei paistaks värskena. Telefoni test on vajalik enne päris jahil kasutusele võtmist.
