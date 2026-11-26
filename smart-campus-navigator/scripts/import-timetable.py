"""Build the first-semester 2026–27 catalog from the supplied BITS Goa PDF.

Requires pdfplumber. Run: python scripts/import-timetable.py source.pdf output.json
"""
import argparse
from collections import defaultdict
import json
from pathlib import Path
import re

import pdfplumber


DAYS = dict(zip(("M", "T", "W", "TH", "F", "S"),
                ("MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY")))
COMPONENTS = {"L", "T", "P", "R", "I"}


def normalize(cell):
    return " ".join((cell or "").split())


def military_hour(hour, period):
    return int(hour) % 12 + (12 if period == "PM" else 0)


def meetings(schedule):
    if not schedule or schedule == "TBA":
        return []
    explicit = re.fullmatch(r"([MTWHFS ]+?) (\d{1,2})(?:[.:](\d{2}))? TO (\d{1,2})(?:[.:](\d{2}))? (AM|PM)", schedule)
    if explicit:
        days, start, start_minute, end, end_minute, period = explicit.groups()
        end_hour = military_hour(end, period)
        start_hour = military_hour(start, period)
        if start_hour > end_hour:
            start_hour -= 12
        return [(DAYS[day], f"{start_hour:02}:{start_minute or '00'}",
                 f"{end_hour:02}:{end_minute or '00'}") for day in days.split()]

    def expand(days, slots):
        result = []
        for slot in slots:
            if not 1 <= slot <= 12:
                raise ValueError(f"Unexpected slot {slot} in {schedule!r}")
            if result and slot == result[-1][1] + 1:
                result[-1] = (result[-1][0], slot)
            else:
                result.append((slot, slot))
        return [(DAYS[day], f"{7 + start:02}:00", "14:00" if end == 6 else f"{7 + end:02}:50")
                for day in days for start, end in result]

    days, slots, result = [], [], []
    for token in schedule.split():
        if token in DAYS:
            if slots:
                result.extend(expand(days, slots))
                days, slots = [], []
            days.append(token)
        elif days and token.isdecimal():
            slots.append(int(token))
        else:
            raise ValueError(f"Unexpected schedule token {token!r} in {schedule!r}")
    if not slots:
        raise ValueError(f"Missing slot in {schedule!r}")
    return result + expand(days, slots)


def extract(source):
    courses = {}
    table_count = 0
    row_count = 0
    meeting_id = 0
    with pdfplumber.open(source) as document:
        for page in document.pages:
            for table in page.extract_tables():
                header = list(map(normalize, table[0]))
                if header[:2] != ["COURSE NO", "COURSE TITLE"]:
                    continue
                if header[4:6] != ["STAT", "SEC"] or header[7:9] != ["SCHEDULE", "ROOM"]:
                    raise ValueError(f"Unexpected table header on page {page.page_number}")
                table_count += 1
                for cells in table[1:]:
                    code, title, _, _, component, number, _, schedule, room, *_ = map(normalize, cells)
                    component = component.upper()
                    if not code or not title or component not in COMPONENTS or not number:
                        raise ValueError(f"Incomplete course row on page {page.page_number}: {cells[:6]!r}")
                    row_count += 1
                    course = courses.setdefault(code, {"code": code, "title": title, "sections": {}})
                    if course["title"] != title:
                        raise ValueError(f"Conflicting titles for {code}")
                    section_id = f"{code}/{component}/{number}"
                    section = course["sections"].setdefault(section_id, {
                        "id": section_id, "component": component, "number": number, "meetings": []
                    })
                    for day, start, end in meetings(schedule.upper()):
                        meeting_id += 1
                        section["meetings"].append({
                            "id": meeting_id, "dayOfWeek": day, "startTime": start,
                            "endTime": end, "room": room if room and room != "TBA" else None
                        })
    if (table_count, row_count, len(courses)) != (44, 802, 377):
        raise ValueError(f"Unexpected source coverage: {table_count} tables, {row_count} rows, {len(courses)} courses")
    for course in courses.values():
        course["sections"] = list(course["sections"].values())
    return {"name": "First semester 2026–2027", "startsOn": "2026-08-03", "endsOn": "2026-11-27",
            "courses": list(courses.values())}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    catalog = extract(args.source)
    args.output.write_text(json.dumps(catalog, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    sections = [section for course in catalog["courses"] for section in course["sections"]]
    print(f'{len(catalog["courses"])} courses, {len(sections)} sections, '
          f'{sum(len(section["meetings"]) for section in sections)} weekly meetings')


if __name__ == "__main__":
    main()
