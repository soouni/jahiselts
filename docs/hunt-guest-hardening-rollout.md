# Jahikoodi uuenduse avaldamine

1. Kontrolli tavapärast vana koodiga sisenemist ja aegumist testandmetega. Avalda uus veebiklient ning kontrolli, et vana koodiga saab endiselt nupust „Ava jaht” siseneda.
2. Avalda uuendatud `hunt-code` Edge Function senise JWT seadistusega. See aktsepteerib mõlemat koodipikkust.
3. Rakenda migratsioon `20261202215000_harden_hunt_guest_codes.sql`. Alles nüüd tekivad uued kümnekohalised koodid. Olemasolevaid neljakohalisi koode ei tühistata ja nende senised piirangud säilivad kuni aegumiseni.
4. Kontrolli testjahil ühe uue koodi loomist, külalise tavapärast sisenemist, võrguühenduse katkemisel andmete piiramist ja aegumisel vaate sulgumist. Kasuta ainult testandmeid.

Privaatsusuuendus kustutab selle brauseri vana püsiva külalisvaate uue kliendi avamisel. Kasutajal võib esimesel korral olla vaja kood uuesti sisestada. Uus vahekaart vajab koodi; sama vahekaardi laadimisel on salvestatud ainult pääsutähis ja kasutaja valitud punkt, mitte teiste osalejate andmed. Levita pole võimalik teada saada ennetähtaegsest tühistamisest, kuid kohalik aegumine kehtib ka siis.

Pärast kümnekohaliste koodide loomist ära taasta vana Edge Functioni ega vana veebiklienti eraldi: need ei tunne uut vormingut. Piira vajadusel uute koodide väljastamist, kuid hoia juba väljastatud vormingute valideerimine alles.
