/**
 * Customer segments Market can size. Shares are published US national figures, each read on its source page on 2026-12-22.
 * A segment without `share` is counted directly in Census data. Never add a figure here without opening its source.
 */
export type Base =
  | { kind: "households" } | { kind: "owners" } | { kind: "renters" } | { kind: "veterans" } | { kind: "remote" }
  | { kind: "people"; min: number; max?: number }
  | { kind: "income"; min: number }
  | { kind: "businesses"; naics?: string };

export interface ShareSource { label: string; year: number; url: string }
export interface Share { low: number; high: number; sources: ShareSource[] }
export type Unit = "households" | "people" | "businesses";
export type Audience = "local" | "online" | "small-business";

export interface Segment {
  id: string;
  label: string;
  words: string[];
  unit: Unit;
  base: Base;
  share?: Share;
  audience: Audience;
  /** Businesses that already serve this market (category ids). */
  serves: string[];
  /** Wikipedia article whose monthly views hint at the busiest month. */
  article?: string;
  /** Where these people already gather. */
  hangout?: string;
}

const src = (label: string, year: number, url: string): ShareSource => ({ label, year, url });
const AVMA = src("AVMA", 2025, "https://www.dvm360.com/view/avma-marks-national-pet-week-as-us-pet-ownership-reaches-77-5-million-households");
const APPA = src("APPA", 2024, "https://www.petage.com/the-state-of-the-pet-industry-2025-report/");
const FWS = src("US Fish & Wildlife", 2022, "https://www.fws.gov/press-release/2023-10/americans-spent-394b-hunting-fishing-and-wildlife-associated-activities-22");
const OIA = src("Outdoor Foundation", 2023, "https://www.ksl.com/article/51071871/from-hiking-to-fishing-americans-heading-outdoors-in-record-numbers");
const EDISON = src("Edison Research", 2026, "https://podnews.net/press-release/infinite-dial-us-2026");
const s = (id: string, label: string, words: string, unit: Unit, base: Base, audience: Audience, serves: string, extra: Partial<Segment> = {}): Segment =>
  ({ id, label, words: words.split("|"), unit, base, audience, serves: serves.split(" ").filter(Boolean), ...extra });
const share = (low: number, high: number, ...sources: ShareSource[]): Share => ({ low, high, sources });
const HH: Base = { kind: "households" };
const from = (min: number, max?: number): Base => ({ kind: "people", min, ...(max !== undefined ? { max } : {}) });

export const SEGMENTS: Segment[] = [
  s("pet-owners", "Pet owners", "pet owner|pet parent|people with pets|pets", "households", HH, "local", "vet pet-store groomer kennel", { share: share(0.586, 0.71, AVMA, APPA), article: "Pet", hangout: "dog parks, vets and pet shops" }),
  s("dog-owners", "Dog owners", "dog owner|dog parent|people with dogs|dog lover", "households", HH, "local", "vet groomer kennel pet-store", { share: share(0.426, 0.426, AVMA), article: "Dog", hangout: "dog parks and groomers" }),
  s("cat-owners", "Cat owners", "cat owner|cat parent|people with cats|cat lover", "households", HH, "local", "vet pet-store", { share: share(0.326, 0.326, AVMA), article: "Cat", hangout: "vets and pet shops" }),
  s("gym-members", "Gym members", "gym member|gym goer|gym-goer|fitness enthusiast|people who work out", "people", from(6), "local", "gym physio sports", { share: share(0.261, 0.261, src("Health & Fitness Association", 2025, "https://www.healthandfitness.org/81-million-americans-were-members-of-a-fitness-facility-in-2025-new-hfa-report-finds/")), article: "Physical_fitness", hangout: "gyms and studios" }),
  s("gardeners", "Gardeners", "gardener|gardening household|people who garden|plant lover|home gardener", "households", HH, "local", "garden hardware florist", { share: share(0.792, 0.841, src("National Gardening Survey", 2025, "https://gardenresearch.com")), article: "Gardening", hangout: "garden centers and farmers markets" }),
  s("anglers", "Anglers", "angler|fisherman|fishermen|people who fish|fishing enthusiast", "people", from(16), "local", "sports campground", { share: share(0.15, 0.15, FWS), article: "Fishing", hangout: "tackle shops and boat ramps" }),
  s("hunters", "Hunters", "hunter|people who hunt", "people", from(16), "local", "sports campground", { share: share(0.06, 0.06, FWS), article: "Hunting", hangout: "outfitters and clubs" }),
  s("birders", "Birdwatchers", "birder|birdwatcher|bird watcher|birding", "people", from(16), "online", "garden pet-store", { share: share(0.37, 0.37, src("US Fish & Wildlife", 2022, "https://www.fws.gov/sites/default/files/documents/2024-11/2022-birding-in-the-us-demographic-and-economic-analysis.pdf")), article: "Birdwatching", hangout: "local bird clubs and nature centers" }),
  s("hikers", "Hikers", "hiker|people who hike", "people", from(6), "local", "sports campground", { share: share(0.2, 0.2, OIA), article: "Hiking", hangout: "trailheads and outdoor shops" }),
  s("campers", "Campers", "camper|people who camp|rv owner", "people", from(6), "local", "campground sports", { share: share(0.177, 0.177, OIA), article: "Camping", hangout: "campgrounds and outdoor shops" }),
  s("runners", "Runners", "runner|jogger|people who run", "people", from(6), "local", "sports gym physio", { share: share(0.179, 0.179, OIA), article: "Running", hangout: "races and running clubs" }),
  s("cyclists", "Cyclists", "cyclist|bike rider|bicyclist|people who bike", "people", from(6), "local", "bike sports", { share: share(0.172, 0.172, OIA), article: "Cycling", hangout: "bike shops and group rides" }),
  s("gamers", "Video gamers", "gamer|video gamer|video game player|people who play video games", "people", from(18), "online", "it", { share: share(0.43, 0.43, src("Pew Research", 2018, "https://www.pewresearch.org/short-reads/2018/09/17/5-facts-about-americans-and-video-games/")), article: "Video_game", hangout: "Discord, Twitch and Reddit" }),
  s("plant-based", "Vegetarians and vegans", "vegetarian|vegan|vegetarian and vegan|plant-based eater|plant based eater", "people", from(18), "online", "cafe restaurant grocery", { share: share(0.05, 0.05, src("Gallup", 2023, "https://news.gallup.com/poll/510038/identify-vegetarian-vegan.aspx")), article: "Veganism", hangout: "food blogs and natural grocers" }),
  s("coffee", "Coffee drinkers", "coffee drinker|coffee lover|people who drink coffee", "people", from(18), "local", "cafe bakery", { share: share(0.66, 0.66, src("National Coffee Association", 2025, "https://www.ncausa.org/Newsroom/More-Americans-Drink-Coffee-Each-Day-Than-Any-Other-Beverage-Bottled-Water-Back-in-Second-Place")), article: "Coffee", hangout: "cafes and offices" }),
  s("podcast", "Podcast listeners", "podcast listener|people who listen to podcasts|podcast fan", "people", from(12), "online", "marketing", { share: share(0.58, 0.58, EDISON), article: "Podcast", hangout: "podcasts and newsletters" }),
  s("homeowners", "Homeowners", "homeowner|home owner|house owner|people who own a home", "households", { kind: "owners" }, "local", "plumber electrician roofer landscaper hvac", { article: "Home_improvement", hangout: "hardware stores and neighborhood groups" }),
  s("renters", "Renters", "renter|tenant|apartment dweller|people who rent", "households", { kind: "renters" }, "local", "real-estate laundry furniture", { article: "Renting", hangout: "apartment buildings and campus boards" }),
  s("high-income", "High-income households", "high income household|affluent household|wealthy household|high-income household|wealthy people|affluent people", "households", { kind: "income", min: 200000 }, "local", "golf jewelry real-estate", { hangout: "clubs, schools and charity events" }),
  s("seniors", "Seniors", "senior|senior citizen|retiree|elderly people|older adult|elderly", "people", from(65), "local", "senior-care pharmacy doctor", { hangout: "senior centers, churches and clinics" }),
  s("young-adults", "Young adults", "young adult|gen z adult|twentysomething|young people|young professional", "people", from(18, 29), "online", "cafe gym bar", { hangout: "Instagram, TikTok and campuses" }),
  s("millennials", "Millennials", "millennial", "people", from(28, 43), "online", "childcare gym cafe", { hangout: "Instagram, podcasts and search" }),
  s("teens", "Teens", "teen|teenager|high schooler", "people", from(13, 17), "online", "tutor sports", { hangout: "schools and clubs, through parents" }),
  s("children", "Children", "child|children|kid|kids|toddler", "people", from(0, 12), "local", "childcare tutor", { hangout: "schools and parks, through parents" }),
  s("veterans", "Veterans", "veteran|military veteran|vets of the military", "people", { kind: "veterans" }, "local", "nonprofit", { hangout: "veterans' groups and VA centers" }),
  s("remote", "Remote workers", "remote worker|people who work from home|work from home|work-from-home employee|home office worker", "people", { kind: "remote" }, "online", "coworking cafe it", { hangout: "LinkedIn, coworking spaces and cafes" }),
  s("adults", "Adults", "adult|people|consumer|shopper|men|women|man|woman|resident", "people", from(18), "local", "restaurant clothes grocery", { hangout: "local events and neighborhood groups" }),
  s("households", "Households", "household|family|families|home", "households", HH, "local", "grocery cleaner childcare", { hangout: "schools and neighborhood groups" }),
  s("businesses", "Small businesses", "small business|business owner|small business owner|business|local business|company|startup|entrepreneur|employer", "businesses", { kind: "businesses" }, "small-business", "accountant marketing insurance", { hangout: "chambers of commerce and trade groups" }),
];
export const getSegment = (id: string) => SEGMENTS.find((x) => x.id === id);
