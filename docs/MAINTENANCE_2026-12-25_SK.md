# Údržba 25. 12. 2026 – Battery Pack Builder 2.3.3

Nastavenie: PUSH = no, ACTIVE_PENTEST = no, TARGET_URL = none. Vetva `maintenance/2026-12-25`, základ `8dd3be0`.

## Opravené chyby

| Závažnosť | Chyba v 2.3.2 | Oprava |
| --- | --- | --- |
| Vysoká | Schéma zapojenia kreslila rôzne vodiče cez seba, takže výkres vyzeral ako skrat (napr. N8 cez N9 pri 13S3P, PACK+ cez susednú skupinu). | Prechody medzi riadkami vedú po vonkajšej strane, PACK+ obchádza susedov. V 2.3.2 bola chybná každá testovaná zostava od 3S (120 zo 128). Nový test kontroluje 1S až 32S, 1P/2P/3P/6P a rôzne počty stĺpcov. |
| Vysoká | Pri schéme na viac strán chýbali značky BMS na zlome strany (13S3P: B6 a B12). | Každá značka B0..BS je v dokumente práve raz. |
| Vysoká | Článok „custom“ alebo napr. „4680“ bez údajov ticho prevzal rozmery, napätie a prúd článku 21700 a označil ich ako údaje od používateľa. | Bez priemeru, dĺžky, napätí a prúdu sa návrh odmietne a chyba vymenuje, čo chýba. |
| Stredná | Pri neúplnom profile nebolo vidieť, ktoré hodnoty sú len predpoklad. | Predpokladané hodnoty sú vymenované vo varovaní aj v pôvode údajov. |
| Stredná | Prijala sa rozteč menšia než priemer článku, držiak nižší než článok aj nominálne napätie mimo rozsahu. | Takýto vstup sa odmietne. |
| Nízka | Cudzie značky „str.“ v anglickej schéme, prekryté popisy, text „21700“ pri iných článkoch, chýbajúce varovanie pri vyčerpaní tabuľky BMS/poistiek. | Opravené. |

Ďalej: opravené cesty v šablóne CI, zastarané údaje v README a STATUS, nepoužitý import v `dust_generate.py`.

## Kontroly

- Plugin: 18/18 testovacích súborov vrátane UI v 3 prehliadačoch. Dva sú nové a na kóde 2.3.2 zlyhajú.
- Vzorky prešli, Python 8/8, Dust 7/7.
- Gitleaks: 0. Trivy a OSV: v repozitári nenašli žiadne balíky na kontrolu.
- Semgrep: 2 upozornenia na dynamickú URL v `dust_backends.py`; schéma je obmedzená na http/https, ponechané.
- Ruff: ostávajú len štýlové pripomienky.
- Desloppify na čistej kópii, len automatická časť: JavaScript 82,2 → 82,1, Python 78,9 → 78,9. Subjektívne hodnotenie nebežalo, preto sa to nedá porovnať so starším skóre 90,3.

## Nespustené

- Penetračné testy (vypnuté nastavením), čítačka obrazovky, tlač etikiet, fyzické overenie batérie.
- Verzia 2.3.3 nebola vyskúšaná priamo v Cindy.

## Na rozhodnutie

- Push vetvy a odoslanie 2.3.3 do marketplace. Zverejnená 2.3.x má chyby uvedené vyššie.
- `docs/media/showcase.gif` a `index-top.png` ukazujú starší výstup.
- `packer.py.bak` ostáva na disku, Git ho ignoruje.
- CI je iba šablóna. Obrazové porovnanie UI vzniklo na Windows a na Linuxe pravdepodobne neprejde.
