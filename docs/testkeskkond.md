# Pärnjõe jahikaardi testkeskkond

Testversioon peab kasutama eraldi HTTPS-päritolu ja eraldi Supabase’i projekti.
Päris projekti aadress ja brauserivõti tõkestatakse ehitamisel; testversioonile
ei pakita tootmise vaikeseadeid. Testversiooni ei avaldata päris domeenil ega
ühendata tootmise autentimise, failide, varukoopiate või andmetega.

## Ühekordne seadistus

1. Loo eraldi Supabase’i projekt. Kontrolli, et projektitunnus ei kattu
   päris projektiga. Rakenda uues projektis hoidla migratsioonid järjekorras:
   need loovad skeemi ja lisavad avaliku aluspiiri, mitte tootmise kasutajaid,
   fotosid ega seansse. Ära taasta tootmise varukoopiat.
2. Vali eraldi privaatne HTTPS-aadress. Määra see testprojekti Auth Site URL-iks
   ja lubatud tagasisuunamiseks ning seadista testprojekti autentimine ja
   liikmeks saamise konks samade põhimõtete järgi, ilma päris kasutajaid üle toomata.
   Lisa testveebi täpne päritolu ainult testprojekti Edge Functionite koopiate
   CORS-loendisse. Hoia funktsioonide JWT-seadistus samana nagu päris keskkonnas.
3. Loo testprojektis väljamõeldud kasutajad ja testandmed. Kasuta ainult testiks
   ette nähtud aadresse, paroole ja koode. Ära salvesta teenuserolli võtit ega
   testkasutajate paroole GitHubi või esirakendusse.
4. Kopeeri `.env.staging.example` failiks `.env.staging.local` ja täida
   testprojekti tunnus, selle avalik võti ning testveebi HTTPS-päritolu.
   Käivita `npm ci` ja `npm run build:staging`. Avalda **dist-staging/** ainult
   eraldi testveebis. Päris GitHub Pagesi töövoog kasutab endiselt **dist/**.
   Aadressil, mis ei klapi seadistatud päritoluga, kuvatakse veateade.

## Kontroll enne päris uuendust

- Avalik leht näitab silti **TESTKESKKOND**.
- Testkasutaja saab sisse logida, välja logida ning pääseb ainult enda rolli vaadetesse.
- Kehtiv vana kood (kui vorming on veel kasutusel) ja uus testkood töötavad.
- Levikaotus peidab teiste andmed; aegumine sulgeb külalisvaate ka ilma levita.
- Testversiooni võrgupäringud ei lähe päris Supabase’i projekti.
- Pärast testimist vabasta kasutaja seanss. Ära kasuta päris inimeste andmeid.

Ühtegi sammu ei loeta läbituks pelgalt eduka ehituse põhjal. Korda kontrolli
iPhone’i Safaris ja kinnita tulemused enne tootmisse avaldamist.
