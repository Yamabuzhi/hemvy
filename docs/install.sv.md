# Installera Hemvy

Räkna med en halvtimme första gången. Du behöver:

- **Homey Pro** med stöd för API-nycklar. Logga in på https://my.homey.app och se om **API-nycklar** finns under Inställningar. Homey Bridge och Homey Cloud stöds inte.
- **Raspberry Pi 4 eller 5** (eller en annan dator med Debian eller Ubuntu) i samma nätverk som Homey.
- Strömadapter och ett minneskort eller hellre en SSD.

## 1. Förbered din Raspberry Pi

1. Hämta **Raspberry Pi Imager** från https://www.raspberrypi.com/software/ och starta programmet.
2. Välj din modell, **Raspberry Pi OS Lite (64-bit)** och ditt minneskort. Allt på kortet raderas.
3. Välj att ändra inställningarna. Fyll i ett namn, till exempel `hemvy`, en användare med bra lösenord, ditt wifi och slå på SSH.
4. Skriv kortet, sätt det i din Pi och anslut strömmen. Vänta ett par minuter.
5. Öppna en terminal på datorn och logga in: `ssh användare@hemvy.local`

## 2. Skapa nyckeln i Homey

1. Öppna https://my.homey.app och gå till **Inställningar → API-nycklar**.
2. Skapa en ny nyckel med namnet `Hemvy`.
3. Ge den bara det som behövs: **se enheter**, **styra enheter**, **se zoner** och **se användare och närvaro**. Utan den sista fungerar allt utom vilka som är hemma.
4. Kopiera nyckeln. Den visas kanske bara en gång. Skicka den aldrig till någon.

## 3. Installera

Kör det här på din Pi. Det hämtar den senaste versionen, packar upp den och installerar:

```
curl -L https://github.com/Yamabuzhi/hemvy/archive/refs/heads/main.tar.gz | tar xz
cd hemvy-main
sudo bash install.sh
```

När det är klart visas en **adress** och en **startkod**. Koden kan visas igen med `hemvy code`.

## 4. Första starten

1. Öppna adressen på en telefon, platta eller dator hemma, till exempel `http://192.168.1.30:8420`.
2. Skriv startkoden, välj ett lösenord och fyll i Homeys adress och nyckeln.
3. Gå till **Inställningar**, välj ort för vädret och bocka ur det du inte vill se.
4. Under **Ditt hus** väljer du våningar, tak, fasad och garage. Kontrollera också var rummen ligger, eftersom Hemvy gissar våning från zonerna i Homey.
5. Ställ in lamporna som du vill ha dem och spara läget som en scen.

## 5. Lägg in din planlösning (valfritt)

Gå till **Inställningar → Lägg in planlösning och bilder**.

1. Välj en bild av planritningen för varje våning. Är den en PDF, ta en skärmbild. Lägg gärna till foton av huset utifrån.
2. Rita rummen själv: tryck på **Markera huset i bilden**, dra en ruta runt ytterväggarna, lägg till rummen och dra dem på plats. Sidan med ytterdörren ska vara nedåt; annars trycker du på **Vrid**.
3. Eller låt din egen AI föreslå allt: välj tjänst, klistra in din API-nyckel, välj modell och tryck på **Föreslå mitt hus**.
4. Kontrollera rummen och tryck på **Spara**.

Du kan använda Claude, OpenAI, Google Gemini eller en egen server som Ollama. Modellen måste kunna läsa bilder. Nyckeln skapar du på tjänstens webbplats, och tjänsten kan ta betalt. Bilderna och rummens namn skickas till tjänsten först när du trycker på knappen. Huset ritas alltid som en rektangel utifrån.

**Tips:** ge både Homey och din Pi en fast adress i routern, så slutar inget att fungera när routern startas om. På telefonen kan du välja "Lägg till på hemskärmen".

## Uppdatera

Kör samma tre rader som i steg 3 igen. Inställningarna sparas. Startar inte den nya versionen läggs den gamla tillbaka.

## Säkerhetskopiera

`hemvy backup` sparar inställningarna i `/var/backups/hemvy`. Filen innehåller din nyckel, så förvara den säkert.

## Om något inte fungerar

| Det här händer | Prova |
|---|---|
| Sidan öppnas inte | Kör `hemvy status`. Kontrollera att telefonen är på samma wifi och inte använder mobildata eller VPN. |
| Hittar ingen Homey | Kontrollera adressen i Homey-appen. Homey och din Pi måste vara på samma nätverk, inte gästnätet. |
| Homey godkände inte nyckeln | Skapa en ny nyckel och kopiera hela. |
| Nyckeln saknar behörighet | Skapa en ny nyckel med behörigheterna i steg 2. |
| En lampa saknas | Kontrollera att enheten har typen lampa i Homey. |
| Glömt lösenordet | Kör `hemvy reset-password` och öppna sidan igen med den nya koden. Lämna Homeys adress tom, så behålls anslutningen. |
| Något annat | Kör `hemvy log` och läs de sista raderna. |

## Ta bort

Gå in i mappen `hemvy-main`. `sudo bash uninstall.sh` tar bort programmet men behåller inställningarna. Lägg till `--settings` för att ta bort allt. Ta sedan bort nyckeln i Homey.
