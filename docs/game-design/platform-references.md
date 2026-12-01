# Platform references

Nineteen units take their proportions and inspector data from a public
reference platform. This page lists them and the policy that governs them. The
data itself lives in `src/game/platforms.ts`; the policy is
[ADR-0002](../adr/0002-real-world-platform-data-is-reference-only-and-gameplay-values-are-disclosed-abstractions.md).

## Accuracy policy

- Real-world reference specifications are kept separate from abstract game hit
  points, credits, speeds, armor and damage.
- Public figures vary by variant and mission load. Each profile names the
  reference variant; "(reference analogue)" means the game unit approximates
  that type rather than claiming to be it.
- Classified or unavailable values — armor thickness, protection levels,
  measured acceleration — are never invented.
- A unit with no profile is generic. It does not falsely claim to be a real
  vehicle.
- Models are original procedural approximations proportioned from public
  dimensions, not CAD or photogrammetry
  ([ADR-0005](../adr/0005-equipment-meshes-are-procedural-game-scale-geometry-from-public-dimensions.md)).

## What a profile holds

Designation, manufacturer, role, silhouette class, length and width (plus
flight-deck width for the carrier), mass, crew, passenger capacity where
published, propulsion and power, maximum and cross-country speed where
published, primary and secondary weapons, protection concept, sensors, design
notes and a source URL. The inspector shows all of it beside the unit's game
values, with a link to the source.

## Referenced platforms

| Game unit | Reference designation |
|---|---|
| Main Battle Tank | M1A2 SEP v3 Abrams |
| M2A4 Bradley IFV | M2A4 Bradley IFV |
| M109A7 Paladin | M109A7 Paladin |
| M270A2 MLRS | M270A2 MLRS |
| M1128 Stryker MGS | M1128 Stryker Mobile Gun System |
| AAVP7A1 Amphibious Assault Vehicle | AAVP7A1 Amphibious Assault Vehicle |
| M1127 Stryker RV | M1127 Stryker RV (reference analogue) |
| M-SHORAD Stryker | M-SHORAD Stryker (reference analogue) |
| F-16C Fighting Falcon | F-16C Fighting Falcon |
| A-10C Thunderbolt II | A-10C Thunderbolt II |
| AH-64E Apache | AH-64E Apache |
| AC-130J Ghostrider | AC-130J Ghostrider (reference analogue) |
| CH-47F Chinook | CH-47F Chinook (reference analogue) |
| Arleigh Burke Destroyer | Arleigh Burke-class Flight IIA destroyer |
| Virginia-class Submarine | Virginia-class Block V attack submarine |
| Ticonderoga Cruiser | Ticonderoga-class guided-missile cruiser |
| Nimitz-class Carrier | Nimitz-class nuclear-powered aircraft carrier |
| LCU Landing Craft | Landing Craft Utility (LCU) 1610 class (reference analogue) |
| Mark VI Patrol Craft | Mark VI patrol boat (reference analogue) |

## Public sources

Every URL cited in `platforms.ts`, plus those listed in the Build 0.9.0 notes.
These are external links and were not re-checked when this page was written.

- Abrams SEPv3: <https://gdls-ausa.com/m1a2-abrams-sepv3/>
- Bradley A4: <https://www.peogcs.army.mil/Portals/126/Documents/GCS-FactSheets.pdf>
- M109A7 Paladin: <https://www.army.mil/article/273189/position_areas_for_artillery_paa_analysis_in_severely_restricted_terrain>
- M270 MLRS: <https://www.lockheedmartin.com/en-us/products/m270.html>
- Stryker family: <https://www.gdls.com/stryker/>
- M-SHORAD: <https://www.leonardo.us/products/m-shorad>
- AAV7: <https://www.baesystems.com/en/product/aav7-amphibious-assault-vehicle>
- F-16: <https://www.af.mil/About-Us/Fact-Sheets/Display/Article/104505/f-16-fighting-falcon/>
- A-10: <https://www.whiteman.af.mil/About/Fact-Sheets/Display/Article/886028/a-10-thunderbolt-ii/>
- US Air Force fact sheets: <https://www.af.mil/About-Us/Fact-Sheets/>
- AH-64E: <https://www.boeing.com/content/theboeingcompany/us/en/defense/military-rotorcraft/ah-64-apache.html>
- CH-47 Chinook: <https://www.boeing.com/defense/ch-47-chinook>
- Arleigh Burke: <https://www.navy.mil/Resources/Fact-Files/Display-FactFiles/Article/2169871/destroyers-ddg/>
- Virginia class: <https://www.navy.mil/Resources/Fact-Files/Display-FactFiles/Article/2169558/attack-submarines-ssn/>
- US Navy fact files: <https://www.navy.mil/Resources/Fact-Files/>
- Ticonderoga class (as cited in `platforms.ts`; a Congressional Budget Office
  report): <https://www.cbo.gov/system/files/2026-11/62860-Battleship.pdf>

The AC-130J, Nimitz, LCU and Mark VI profiles cite only the generic Air Force
fact-sheet or Navy fact-file index pages, not a platform-specific page.

## Scale on the battlefield

Footprints are reference length × a domain scale (ground 3.1, air 2.1, sea
0.32 world units per metre), clamped to 16–95 units, with width from the
published length-to-beam ratio. Domains are therefore not to scale with each
other: ships are shrunk and aircraft enlarged so both stay legible beside
ground units. See [ADR-0005](../adr/0005-equipment-meshes-are-procedural-game-scale-geometry-from-public-dimensions.md).
