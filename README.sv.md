# Hemvy

En dashboard för hemmet med Homey Pro. Den körs på en Raspberry Pi och stannar hemma. *[In English](README.md)*

![Första sidan med ett påhittat hem](docs/images/home.jpg)

- Ett 3D-hus på första sidan. Välj våningar, tak, fasad och garage så att det liknar ditt, titta in på varje våning och tryck på ett rum för att tända eller släcka
- Ladda upp din planritning och rita rummen ovanpå, eller låt din egen AI (Claude, OpenAI, Gemini eller en egen server) föreslå huset
- Fönstren lyser där lampor är tända, trädgården följer årstiden och vädret, och elen rör sig mellan elnät, sol, batteri och hus
- En energisida med dygnets kurva och vad som drar mest just nu
- Lampor och dimmer, scener, klimat, dörrar, lås, larm, batterier, vilka som är hemma och väder
- Fungerar på väggplattor, telefoner och datorer, på svenska och engelska, ljust och mörkt
- Demo med ett påhittat hem, så att du kan prova utan Homey

**[Installationsguide](docs/install.sv.md)**

| Rita rummen på din planritning | Se dem i 3D |
|---|---|
| ![Rita rummen](docs/images/plan.jpg) | ![Rummen i 3D](docs/images/rooms.jpg) |

## Säkert från början

- Nyckeln till Homey sparas på din egen dator och skickas aldrig till webbsidan.
- Bara lampor kan ändras. Lås, larm och sensorer visas bara.
- Allt kräver lösenord. Besökare utanför hemmanätet nekas.
- Ingen spårning. Från internet hämtas bara vädret, med avrundade koordinater. Ansluter du en egen AI skickas bilderna av huset och rummens namn dit, men först när du trycker på knappen.

Öppna inte Hemvy mot internet med portvidarebefordran.

## Bra att veta

Det här är en tidig version av ett hobbyprojekt, utan löfte om hjälp. Delen där en AI föreslår huset är hittills bara provad mot en testserver, så kontrollera förslaget innan du sparar. Det är inte gjort eller godkänt av Athom eller Homey.
Väderdata från [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0), gratis för icke-kommersiell användning.
Följer med: [Three.js](https://threejs.org/) (MIT) och ytor från [Poly Haven](https://polyhaven.com/) (CC0). Båda hämtas från din egen Pi.
