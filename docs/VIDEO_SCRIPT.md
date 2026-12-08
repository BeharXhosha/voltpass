# VoltPass: 2-minute demo video script

Record at 1280×800 or larger, browser zoom 100 %, the full stack running with a clean state
(`docker compose down -v && docker compose up -d`). Open two tabs: **VoltPass** and the **Trust console**.
Narration is in English (the judges are Compellio). Target: 1:55.

| Time | Screen | Narration |
|---|---|---|
| 0:00–0:12 | Market page listing "Arta E-Compact 77 · Battery 96 %" (or a slide with a real used-EV listing) | "In Kosovo, most cars are imported used from the EU. For an electric car the battery is a third of the price, and 'battery 96 %' in a listing is impossible to check. From February 2027 the EU requires a battery passport. VoltPass makes it checkable." |
| 0:12–0:30 | Overview → click **Run the demo battery**. Cut to Trust console showing `POST /api/v1/TAR 201`, `PUT … 201` lines | "The manufacturer issues the passport as a TAR in the Compellio Registry. A Munich workshop records two health tests, Kosovo Customs records the import, a Prishtina workshop records the latest test. Each one is signed by that organisation and anchored as a new TAR version." |
| 0:30–0:55 | Passport page: green banner, SoH curve, scroll to the proof table | "A buyer scans the QR code. VoltPass reads every version from the Registry, recomputes SHA-256 of the canonical JSON and compares it with the checksum stored in that passport's smart contract, version by version. It also checks every signature against the signer's own organisation TAR." |
| 0:55–1:05 | Zoom on the red listing box: claims 96 %, anchored 86.9 % | "And the dealer's 96 % claim? The last anchored test says 86.9 %." |
| 1:05–1:25 | Trust console → Tamper lab → **Rewrite SoH in the Registry store** → passport turns red | "Now the attack: someone with access to the Registry server rewrites the stored health to 96 %. Nothing on-chain changes, so every reader immediately sees: changed after anchoring, and the workshop's signature no longer matches. VoltPass also refuses to write on top of it." Click **Restore**. |
| 1:25–1:40 | Workshop & Customs → sign in as AutoTest → **Create signing key for this browser** → record a SoH test with the PDF report attached | "Every write is signed on the writer's own device. The key is generated in the browser and only its address is published in the workshop's organisation TAR. Our server cannot write in anyone's name, and the PDF's hash is signed with the test." |
| 1:40–1:52 | Second life → sign in as Diell → **Sign both & link passports** → original shows "Frozen on-chain" | "At 87 % the battery is still worth a lot. A Ferizaj solar installer gives it a second life: a new passport linked to the original, as Article 77 requires, and the original contract is frozen with DCAPv2 replace()." |
| 1:52–2:00 | Overview with the countdown | "VoltPass: battery passports you can check, not just read. Open API for workshop benches, CLI verifier, tests in CI. Starting with Kosovo's used-EV dealers and workshops." |

**Tips**
* Run the demo once before recording, so the images are pulled and the first contract deployment is warm, then `docker compose down -v` for a clean take.
* Speed up the ~20 s demo registration in editing (show the console lines scrolling).
* Show at least one real API call on screen (the Trust console or Swagger at http://localhost:6060/swagger). The judges look for proper use of the Registry API.
