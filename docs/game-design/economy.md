# Economy and construction

Credits, power, ore and the production pipeline. Values are from
`src/game/engine.ts` as of 2026-11-30; the code is authoritative.

## Starting position

| | Blue (player) | Red (enemy) |
|---|---|---|
| Credits | 3,200 | 3,200 (its own budget, the same starting amount) |
| Structures | Command HQ, 2 × Power Station, Ore Refinery, Training Barracks, Vehicle Works | Command HQ, Power Station, Vehicle Works |
| Units | Ore Harvester, Rifle Squad, Main Battle Tank | Main Battle Tank, Rocket Trooper |

The blue base starts with 220 generation against 175 demand, so it runs
normally until you add consumers.

## Requisition credits

Credits are the only currency. They are spent when you place an order and come
from one source: **ore delivered to a refinery**, at 2 credits per ore unit.
There is no passive income. Cancelling a structure placement refunds it in full
(see [construction](#construction)).

## Power

Every structure has a power value: generators add capacity (Power Station
+110, Fusion Plant +260), everything else consumes (from 10 for a bunker to 90
for the Research Lab; the Command HQ uses 35). The grid is **all-or-nothing**
across the whole base: if total demand exceeds total generation, the grid is in
**brownout** and every consuming structure is unpowered at once.

During a brownout:

- The production queue stops advancing.
- Turrets, SAM batteries and bunkers stop firing.
- Radar coverage drops to zero, and every other consuming structure (including
  the HQ) stops providing vision — see [fog of war](fog-of-war.md).
- Repair depots stop repairing, refuelling and rearming, and stop restocking
  logistics vehicles.
- Ground units out of ammunition will not resupply at a depot, and naval units
  will not resupply at an unpowered Naval Yard.

Restoring generation (or losing consumers) ends the brownout immediately. Power
has no geography — distance from a generator does not matter — and nothing is
prioritised.

## Ore and harvesters

Three finite deposits hold **5,400 ore** in total:

| Field | Position (x, y) | Ore |
|---|---|--:|
| 1 | 760, 230 | 1,800 |
| 2 | 900, 390 | 2,200 |
| 3 | 430, 570 | 1,400 |

Deposits never regenerate; the renderer shrinks them as they deplete.

A harvester works on its own:

1. Picks the nearest non-empty field (and sticks with it while ore remains).
2. Mines at 18 ore per second once within 38 units, up to a 100-ore load.
3. Drives to the nearest friendly refinery and, within 88 units, converts the
   load at **2 credits per ore** (a full load is 200 credits).
4. When a field empties, it searches for another.

A harvester's capacity is 100 ore (`HARVESTER_CAPACITY` in
[engine.ts](../../src/game/engine.ts)). A load within a rounding error of
capacity counts as full, so it delivers rather than driving back to mine.

Red harvesters feed the enemy budget the same way. Harvester cargo, the
assigned field, return state and depletion are all saved.

## Production

**Units** (infantry, vehicles, aircraft, ships) go into a single production
queue. The cost is paid up front; only the item at the head of the queue makes
progress, and only while the grid is online.

| Domain | Build time | Appears beside |
|---|--:|---|
| Infantry | 2.4 s | Training Barracks |
| Vehicle | 5.2 s | Vehicle Works |
| Aircraft | 6.5 s | Air Command |
| Naval | 7.6 s | Naval Yard |

The build menu is split into tabs by domain, but the queue is shared: a ship at
the head of the queue holds up the infantry behind it.

An order is refused when credits are short or a prerequisite is missing (see the
**Requires** column in [units](units.md)). Outside sandbox, it is also refused
when its producing building does not exist, with `Requires <building>.` and no
credits taken. Infantry need a Training Barracks, vehicles a Vehicle Works,
aircraft an Air Command and ships a Naval Yard.

The producing building is checked on every simulation step, including during a
brownout. If the head of the queue has lost its producer, the item is removed and
its full cost is refunded, and the message says so. A unit is announced as ready
for deployment only when it has spawned.

## Construction

**Structures and infrastructure** are not queued. Buying one enters placement
mode; the structure appears instantly when placed.

A site is valid when:

- you still have a Command HQ, and the site is within **500 units** of it;
- nothing is within 45 units of the site (18 units for infrastructure);
- a Naval Yard is on the southern coastline (`y ≥ 690`).

The preview shows each candidate site as valid or invalid and the reason.

### Laying lines

Roads, walls and supply conduits can be laid as a line: press, drag and
release. Segments are placed along the drag every 36 units (roads) or 24 units
(walls, conduits). The first segment was paid when you bought it; each further
segment is charged as it is laid. Obstructed segments are skipped, and laying
stops when credits run out — the result message reports how many were laid,
obstructed and unfunded. If no segment is valid the order stays open.

### Cancelling

Right-click or `Esc` cancels placement and refunds the full price. Buying
another structure or infrastructure piece while one is pending refunds the
first.

## The enemy economy

The red side follows the same rules with its own budget, with three differences:

- **Planner.** After the first 14 seconds, and roughly every 9.5 seconds after,
  the enemy picks one thing to build, in priority order: power (if generation is
  within 45 of demand), refinery, factory, harvester, repair depot, logistics
  truck, recovery vehicle; then, if the player has aircraft, barracks → radar →
  M-SHORAD (each a prerequisite of the next); otherwise a Stryker MGS. If it
  has no refinery–harvester pair to earn with and cannot afford the item it
  wants, it builds a Stryker MGS instead of waiting for credits that will never
  arrive; while it is earning, it waits.
- **Timed queue.** The enemy reserves the cost and builds one item at a time,
  taking `max(1.5 s, cost × 5 ms)`. Structures are produced by its HQ (no power
  needed); units by its Vehicle Works (power needed). Sites are searched on
  rings around the producer. If the producer is lost, the job is refunded.
- **Attack orders.** Each planning cycle, every red combat vehicle is ordered
  toward the blue Command HQ.
