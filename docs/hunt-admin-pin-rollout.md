# Neljakohaline jahikood ja administraatori valik

Külaline sisestab neli numbrit ja vajutab „Ava külalisvaade“. Administraator
või omanik saab jahi paneelis valida koodi ise. Jahijuhil jääb juhusliku koodi
loomise võimalus. Nõrku ja teisel jahil aktiivseid koode ei saa määrata.
Vigane või juba kasutusel olev uus kood ei tühista vana. Sama koodi
salvestamine ei pikenda selle kehtivust.

Avalda esmalt `20261203073000_admin_four_digit_hunt_codes.sql`, seejärel
veebiklient. Olemasolev `hunt-code` Edge Function toetab neljakohalist koodi
juba praegu; selle avaldamist ei ole tarvis korrata. Ära rakenda vana
kümnekohalise koodi muudatust eraldi pärast seda migratsiooni: see kirjutaks
juhusliku koodi loomise uuesti üle. Uues keskkonnas rakenda migratsioonid
ajalises järjekorras, et viimane reegel jääks kehtima.

Kui teises keskkonnas on väljastatud kümnekohalisi koode, tuleb need enne
üksnes neljakohalist koodi lubava veebikliendi avaldamist asendada.
Külalisvaate võrguvälise aegumise kaitse, koodi 48-tunnine kehtivus ja
neljakohaliste koodide katsete piirangud jäävad alles.
