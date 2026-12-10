# Ranking rules format

A rules file is JSON:

```json
{
  "name": "My rules",
  "tiers": { "A": 55, "B": 35 },
  "rules": [
    { "id": "size", "label": "50-1000 people", "field": "employees", "op": "between", "value": [50, 1000], "points": 25 },
    { "id": "hiring-sales", "label": "Hiring sales", "field": "jobs", "op": "listHas", "value": "sales", "points": 15 },
    { "id": "us", "label": "Home market", "field": "country", "op": "in", "value": ["US", "CA"], "points": 10 },
    { "id": "tiny", "label": "Too small", "field": "employees", "op": "lte", "value": 5, "points": -20 }
  ],
  "overrides": []
}
```

`tiers.A` and `tiers.B` are minimum scores. Negative points push an account down.

| op | Matches when the field... | value |
|:---|:---|:---|
| eq / neq | equals / doesn't equal | "US" |
| in | is one of | ["US","CA"] |
| gte / lte | is at least / at most | 50 |
| between | is within a range | [10, 500] |
| exists / missing | has a value / is empty | (none) |
| contains | contains text | "cloud" |
| truthy | is yes, true or 1 | (none) |
| listHas | list includes an item | "HubSpot" |
| listCount | list has at least N items | 3 |

`field` is a CSV column name (lowercase) or one of the list columns: jobs, tech, mentions, repos, subdomains, notes.

## Email templates

Templates use merge fields: `{{name}}` (account name), any column like `{{industry}}`, `{{list:jobs}}` (first items of a list), and `{{field | fallback}}`. A missing field without a fallback becomes `[verify: field]`, never a blank.
