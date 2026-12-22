/** Kinds of businesses Find can look for, with the code each free source uses for them. */
export interface Category {
  id: string;
  label: string;
  words: string[];
  /** OpenStreetMap tags, "key:value". */
  osm: string[];
  /** NAICS code in County Business Patterns. */
  naics?: string;
  /** NPPES taxonomy description. */
  nppes?: string;
  /** A source made for this kind of business. */
  special?: "brewery" | "bank" | "college" | "nonprofit";
}

const c = (id: string, label: string, words: string, osm: string, naics?: string, extra: Partial<Category> = {}): Category =>
  ({ id, label, words: words.split("|"), osm: osm.split(" ").filter(Boolean), ...(naics ? { naics } : {}), ...extra });

export const CATEGORIES: Category[] = [
  c("vet", "Vets", "vet|veterinarian|veterinary clinic|animal hospital|veterinary", "amenity:veterinary", "541940"),
  c("pet-store", "Pet stores", "pet store|pet shop|pet supply store|pet supplies", "shop:pet", "453910"),
  c("groomer", "Pet groomers", "groomer|pet groomer|dog groomer|pet grooming|dog grooming", "shop:pet_grooming", "812910"),
  c("kennel", "Pet boarding", "kennel|pet boarding|dog daycare|dog boarding|pet sitter", "amenity:animal_boarding", "812910"),
  c("shelter", "Animal shelters", "animal shelter|animal rescue|humane society", "amenity:animal_shelter", "813312", { special: "nonprofit" }),
  c("dentist", "Dentists", "dentist|dental office|dental practice|dental clinic", "amenity:dentist healthcare:dentist", "621210", { nppes: "Dentist" }),
  c("doctor", "Doctors", "doctor|physician|medical practice|family doctor|primary care|clinic", "amenity:doctors amenity:clinic", "621111", { nppes: "Family Medicine" }),
  c("chiropractor", "Chiropractors", "chiropractor|chiropractic", "healthcare:chiropractor", "621310", { nppes: "Chiropractor" }),
  c("physio", "Physical therapists", "physical therapist|physiotherapist|physical therapy|pt clinic", "healthcare:physiotherapist", "621340", { nppes: "Physical Therapist" }),
  c("optometrist", "Eye doctors", "optometrist|eye doctor|optician|eye care", "healthcare:optometrist shop:optician", "621320", { nppes: "Optometrist" }),
  c("therapist", "Therapists", "therapist|counselor|psychologist|mental health practice|psychotherapist", "healthcare:psychotherapist", "621330", { nppes: "Counselor" }),
  c("pharmacy", "Pharmacies", "pharmacy|drugstore|drug store", "amenity:pharmacy", "446110", { nppes: "Pharmacy" }),
  c("senior-care", "Senior care", "senior care|nursing home|assisted living|elder care|retirement home", "amenity:nursing_home social_facility:assisted_living social_facility:nursing_home", "623312", { nppes: "Assisted Living Facility" }),
  c("hair", "Hair salons", "hair salon|hairdresser|barber|barbershop|barber shop|hair stylist|salon", "shop:hairdresser", "812112"),
  c("beauty", "Beauty and nails", "beauty salon|nail salon|spa|day spa|med spa|esthetician", "shop:beauty leisure:spa", "812113"),
  c("tattoo", "Tattoo studios", "tattoo shop|tattoo studio|tattoo artist|tattoo parlor", "shop:tattoo", "812199"),
  c("gym", "Gyms", "gym|fitness center|fitness studio|yoga studio|pilates studio|health club", "leisure:fitness_centre", "713940"),
  c("restaurant", "Restaurants", "restaurant|diner|eatery|bistro", "amenity:restaurant", "722511"),
  c("cafe", "Cafes", "cafe|café|coffee shop|coffee house|tea room", "amenity:cafe shop:coffee", "722515"),
  c("bar", "Bars", "bar|pub|tavern|night club|nightclub", "amenity:bar amenity:pub", "722410"),
  c("brewery", "Breweries", "brewery|craft brewery|brewpub|taproom|microbrewery", "craft:brewery", "312120", { special: "brewery" }),
  c("bakery", "Bakeries", "bakery|bake shop|cake shop", "shop:bakery", "311811"),
  c("caterer", "Caterers", "caterer|catering company|catering", "craft:caterer", "722320"),
  c("grocery", "Grocery stores", "grocery store|grocer|supermarket|corner store|bodega|convenience store", "shop:supermarket shop:convenience", "445110"),
  c("florist", "Florists", "florist|flower shop", "shop:florist", "453110"),
  c("garden", "Garden centers", "garden center|garden centre|plant nursery|nursery garden", "shop:garden_centre", "444220"),
  c("clothes", "Clothing shops", "clothing store|clothing shop|boutique|clothes shop|apparel store", "shop:clothes shop:boutique", "448140"),
  c("jewelry", "Jewelers", "jeweler|jewelry store|jewellery shop", "shop:jewelry", "448310"),
  c("gift", "Gift shops", "gift shop|souvenir shop|gift store", "shop:gift", "453220"),
  c("books", "Bookstores", "bookstore|book store|bookshop|comic shop", "shop:books", "451211"),
  c("furniture", "Furniture stores", "furniture store|home decor store|interior shop", "shop:furniture shop:interior_decoration", "442110"),
  c("hardware", "Hardware stores", "hardware store|home improvement store", "shop:hardware shop:doityourself", "444130"),
  c("bike", "Bike shops", "bike shop|bicycle shop|bicycle store|bike store", "shop:bicycle", "451110"),
  c("sports", "Sports shops", "sports shop|sporting goods store|outdoor store|outfitter|fishing shop|tackle shop|golf shop", "shop:sports shop:outdoor shop:fishing", "451110"),
  c("golf", "Golf courses", "golf course|golf club|country club", "leisure:golf_course", "713910"),
  c("campground", "Campgrounds", "campground|rv park|camp site|campsite", "tourism:camp_site tourism:caravan_site", "721211"),
  c("hotel", "Hotels", "hotel|motel|inn|bed and breakfast|guest house", "tourism:hotel tourism:motel tourism:guest_house", "721110"),
  c("venue", "Event venues", "event venue|wedding venue|banquet hall|event space", "amenity:events_venue", "531120"),
  c("auto-repair", "Auto repair", "auto repair|mechanic|car repair|auto shop|garage|tire shop|body shop", "shop:car_repair shop:tyres", "811111"),
  c("car-dealer", "Car dealers", "car dealer|car dealership|auto dealer|used car dealer", "shop:car", "441110"),
  c("plumber", "Plumbers", "plumber|plumbing company|plumbing", "craft:plumber", "238220"),
  c("electrician", "Electricians", "electrician|electrical contractor", "craft:electrician", "238210"),
  c("hvac", "Heating and cooling", "hvac|heating and cooling|air conditioning company|hvac contractor", "craft:hvac", "238220"),
  c("roofer", "Roofers", "roofer|roofing company|roofing contractor", "craft:roofer", "238160"),
  c("builder", "Builders", "builder|general contractor|contractor|construction company|home builder|remodeler", "craft:builder office:construction_company craft:carpenter", "236118"),
  c("landscaper", "Landscapers", "landscaper|landscaping company|lawn care|gardener for hire|landscaping", "craft:gardener", "561730"),
  c("cleaner", "Cleaners", "cleaning company|house cleaner|janitorial service|maid service|cleaning service", "office:cleaning craft:cleaning", "561720"),
  c("laundry", "Laundry and dry cleaning", "laundromat|dry cleaner|laundry", "shop:laundry shop:dry_cleaning", "812320"),
  c("real-estate", "Real estate offices", "real estate agent|realtor|real estate agency|real estate office|property manager", "office:estate_agent", "531210"),
  c("lawyer", "Law firms", "lawyer|law firm|attorney|law office", "office:lawyer", "541110"),
  c("accountant", "Accountants", "accountant|cpa|bookkeeper|accounting firm|tax preparer", "office:accountant office:tax_advisor", "541211"),
  c("insurance", "Insurance agents", "insurance agent|insurance agency|insurance broker", "office:insurance", "524210"),
  c("marketing", "Marketing agencies", "marketing agency|ad agency|advertising agency|design agency|web design agency", "office:advertising_agency", "541810"),
  c("it", "IT companies", "it company|software company|it service|tech company|managed service provider|msp", "office:it shop:computer", "541512"),
  c("photographer", "Photographers", "photographer|photo studio|wedding photographer", "craft:photographer shop:photo", "541921"),
  c("bank", "Banks", "bank|community bank|local bank", "", "522110", { special: "bank" }),
  c("childcare", "Childcare", "childcare|child care|daycare|day care|preschool|nursery school", "amenity:childcare amenity:kindergarten", "624410"),
  c("tutor", "Tutoring and lessons", "tutor|tutoring center|music school|language school|dance studio|driving school", "amenity:music_school amenity:language_school amenity:prep_school leisure:dance amenity:driving_school", "611691"),
  c("college", "Colleges", "college|university|community college|universities", "", "611310", { special: "college" }),
  c("church", "Places of worship", "church|place of worship|synagogue|mosque|temple", "amenity:place_of_worship", "813110"),
  c("nonprofit", "Nonprofits", "nonprofit|non-profit|charity|foundation|ngo|not for profit", "office:ngo office:charity office:association", "813319", { special: "nonprofit" }),
  c("farm", "Farm shops", "farm shop|farm stand|farm store|farmers market", "shop:farm amenity:marketplace", "445230"),
  c("coworking", "Coworking spaces", "coworking space|coworking|shared office", "amenity:coworking_space office:coworking", "531120"),
];

export const getCategory = (id: string) => CATEGORIES.find((x) => x.id === id);

/** Lower case, no punctuation, simple singular: "Hair Salons!" -> "hair salon", "breweries" -> "brewery". */
export function normWords(s: string): string {
  return s.toLowerCase().replace(/[^\p{L}\p{N}&\s-]/gu, " ").split(/\s+/).filter(Boolean).map(singular).join(" ");
}
function singular(w: string): string {
  if (/ies$/.test(w) && w.length > 4) return `${w.slice(0, -3)}y`;
  if (/(ch|sh|x|ss)es$/.test(w)) return w.slice(0, -2);
  if (/[^s]s$/.test(w) && w.length > 3 && !/(us|is)$/.test(w)) return w.slice(0, -1);
  return w;
}

const LOOKUP = CATEGORIES.map((cat) => ({ cat, words: [cat.label, ...cat.words].map(normWords) }));
const hasPhrase = (text: string, phrase: string) => ` ${text} `.includes(` ${phrase} `);

/** Best category for what the user typed, plus close ones to offer when nothing fits. */
export function matchCategory(text: string): { hit?: Category; close: Category[] } {
  const t = normWords(text);
  if (!t) return { close: [] };
  let hit: Category | undefined, len = 0;
  for (const { cat, words } of LOOKUP) for (const w of words) if (w.length > len && hasPhrase(t, w)) { hit = cat; len = w.length; }
  if (hit) return { hit, close: [] };
  const parts = t.split(" ").filter((p) => p.length >= 3);
  const close = LOOKUP.map(({ cat, words }) => ({ cat, n: parts.filter((p) => words.some((w) => w.split(" ").some((x) => x.length >= 3 && (x.startsWith(p.slice(0, 4)) || p.startsWith(x))))).length }))
    .filter((x) => x.n > 0).sort((a, b) => b.n - a.n).slice(0, 5).map((x) => x.cat);
  return { close };
}
