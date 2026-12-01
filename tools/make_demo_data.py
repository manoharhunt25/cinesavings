"""Generate synthetic demo data for Cinesavings (no real person's history).
Usage: python3 tools/make_demo_data.py > www/data/demo-data.json"""
import json, random, datetime as dt
random.seed(7)
TITLES = ["Dune: Part Two","Inside Out 2","Deadpool & Wolverine","Wicked","Gladiator II","Moana 2","Twisters","Alien: Romulus",
  "Godzilla x Kong: The New Empire","Kingdom of the Planet of the Apes","Furiosa","Beetlejuice Beetlejuice","The Wild Robot",
  "Mission: Impossible - The Final Reckoning","Sinners","Thunderbolts*","Superman","Jurassic World Rebirth","F1",
  "The Fantastic Four: First Steps","Weapons","Avatar: Fire and Ash","Zootopia 2","Kalki 2898 AD","Pushpa 2: The Rule",
  "Demon Slayer: Infinity Castle","The Batman Part II","Spider-Man: Brand New Day","The Odyssey","Toy Story 5"]
THEATRES = [("Demo Riverside 16", {"1": "IMAX"}, 10.99), ("Demo Lakeshore 24", {"12": "Dolby Cinema", "1": "IMAX"}, 13.49),
            ("Demo Oak Park 8", {}, 9.49)]
LANG = {"Kalki 2898 AD": "Telugu", "Pushpa 2: The Rule": "Telugu", "Demon Slayer: Infinity Castle": "Japanese"}
rows, start = [], dt.datetime(2025, 1, 4)
day = start
while day < dt.datetime(2026, 12, 20):
    day += dt.timedelta(days=random.choice([2, 3, 4, 5, 6, 8]))
    n = 2 if random.random() < 0.12 else 1
    for k in range(n):
        th, plf, base = random.choices(THEATRES, weights=[6, 2, 1])[0]
        aud = random.choice(list(plf) + [str(random.randint(2, 15)) for _ in range(3)])
        fmt = plf.get(aud, "Standard")
        price = round(base + {"IMAX": 6, "Dolby Cinema": 6.5}.get(fmt, 0), 2)
        hour = random.choice([13, 16, 18, 19, 19, 20, 21])
        when = day.replace(hour=min(hour + 3 * k, 23), minute=random.choice([0, 15, 30, 45]))
        title = random.choice(TITLES)
        qty = 2 if random.random() < 0.1 else 1
        alist = 0 if random.random() < 0.06 else 1
        paid_t = qty - alist
        paid = round(paid_t * price * 1.0925 + (1.89 * paid_t if paid_t else 0), 2)
        rows.append(dict(order=str(9000000000 + len(rows)), order_date=when.strftime("%-m/%-d/%Y"), entourage=False, title=title,
            showtime=when.isoformat(), theatre=th, auditorium=aud, seats=f"{random.choice('FGHJK')}{random.randint(8,16)}",
            format=fmt, format_source="auditorium" if fmt != "Standard" else "default", language=LANG.get(title, "English"),
            qty=qty, alist_tickets=alist, paid_tickets=paid_t, ticket_price=price, gross=round(price * qty, 2),
            alist_savings=round(price * alist, 2), waived_fee=1.89 if alist else 0, paid=paid, tax=0, special=False, status="watched",
            mine=bool(alist), friend_seats=paid_t, friend_paid=paid))
data = dict(generated="2026-11-30", demo=True, rows=rows, other=[dict(order="9100000001", date="7/4/2026", kind="food", paid=14.5)],
            knownThreads=[], lastEmail="2000-01-01", std={})
print(json.dumps(data, separators=(",", ":")))
