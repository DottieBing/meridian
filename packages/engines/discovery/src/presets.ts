/**
 * What discovery can look for. Nothing here is tied to a country: any preset runs in any country or city.
 * Source: OpenStreetMap, which only knows places on a map. Online-only stores, brands without premises and
 * people working from home are mostly missing from it, and need a second discovery provider.
 */
export const PRESETS = {
  dentist: {
    label: 'Dental clinics', industry: 'healthcare', niche: 'dental',
    filters: ['["amenity"="dentist"]', '["healthcare"="dentist"]'],
  },
  clinic: {
    label: 'Clinics and doctors', industry: 'healthcare', niche: 'clinic',
    filters: ['["amenity"~"^(clinic|doctors)$"]', '["healthcare"~"^(clinic|doctor|centre)$"]'],
  },
  hospital: {
    label: 'Hospitals', industry: 'healthcare', niche: 'hospital',
    filters: ['["amenity"="hospital"]'],
  },
  pharmacy: {
    label: 'Pharmacies', industry: 'healthcare', niche: 'pharmacy',
    filters: ['["amenity"="pharmacy"]'],
  },
  therapy: {
    label: 'Physiotherapists, psychologists and therapists', industry: 'healthcare', niche: 'therapy',
    filters: ['["healthcare"~"^(physiotherapist|psychotherapist|alternative|podiatrist|speech_therapist)$"]'],
  },
  optician: {
    label: 'Opticians', industry: 'healthcare', niche: 'optician',
    filters: ['["shop"="optician"]', '["healthcare"="optometrist"]'],
  },
  vet: {
    label: 'Vets', industry: 'healthcare', niche: 'veterinary',
    filters: ['["amenity"="veterinary"]'],
  },
  beauty_spa: {
    label: 'Beauty salons and spas', industry: 'health_beauty', niche: 'beauty_spa',
    filters: ['["shop"="beauty"]', '["leisure"="spa"]', '["beauty"~"."]'],
  },
  hair: {
    label: 'Hairdressers and barbers', industry: 'health_beauty', niche: 'hair',
    filters: ['["shop"="hairdresser"]'],
  },
  gym: {
    label: 'Gyms and fitness studios', industry: 'health_beauty', niche: 'fitness',
    filters: ['["leisure"="fitness_centre"]', '["amenity"="gym"]'],
  },
  hotel: {
    label: 'Hotels, guest houses, apartments', industry: 'hospitality', niche: 'accommodation',
    filters: ['["tourism"~"^(hotel|guest_house|apartment|hostel|motel)$"]'],
  },
  restaurant: {
    label: 'Restaurants', industry: 'hospitality', niche: 'restaurant',
    filters: ['["amenity"="restaurant"]'],
  },
  cafe_bakery: {
    label: 'Cafes and bakeries', industry: 'hospitality', niche: 'cafe',
    filters: ['["amenity"="cafe"]', '["shop"~"^(bakery|pastry|confectionery)$"]'],
  },
  events_venue: {
    label: 'Event venues and caterers', industry: 'hospitality', niche: 'events',
    filters: ['["amenity"~"^(events_venue|conference_centre)$"]', '["craft"="caterer"]', '["shop"="party"]'],
  },
  travel: {
    label: 'Travel agencies and tour operators', industry: 'hospitality', niche: 'travel',
    filters: ['["shop"="travel_agency"]', '["office"="travel_agent"]'],
  },
  law: {
    label: 'Law firms', industry: 'professional_services', niche: 'law',
    filters: ['["office"="lawyer"]'],
  },
  accounting: {
    label: 'Accountants and tax advisers', industry: 'professional_services', niche: 'accounting',
    filters: ['["office"~"^(accountant|tax_advisor)$"]'],
  },
  architect: {
    label: 'Architects, engineers and surveyors', industry: 'professional_services', niche: 'architecture',
    filters: ['["office"~"^(architect|engineer|surveyor)$"]'],
  },
  insurance_finance: {
    label: 'Insurance and financial advisers', industry: 'professional_services', niche: 'finance',
    filters: ['["office"~"^(insurance|financial|financial_advisor)$"]'],
  },
  marketing_it: {
    label: 'Marketing, design and IT companies', industry: 'professional_services', niche: 'marketing_it',
    filters: ['["office"~"^(advertising_agency|marketing|graphic_design|it|web_design)$"]'],
  },
  professional: {
    label: 'Professional services (law, accounting, architecture, consulting, insurance)', industry: 'professional_services', niche: null,
    filters: ['["office"~"^(lawyer|accountant|tax_advisor|architect|consulting|insurance)$"]'],
  },
  real_estate: {
    label: 'Estate agents and property managers', industry: 'real_estate', niche: 'real_estate',
    filters: ['["office"~"^(estate_agent|property_management)$"]'],
  },
  trades: {
    label: 'Builders, plumbers, electricians and other trades', industry: 'home_services', niche: 'trades',
    filters: ['["craft"~"^(builder|plumber|electrician|roofer|painter|carpenter|hvac|tiler|gardener|locksmith|glaziery)$"]', '["office"="construction_company"]'],
  },
  cleaning_laundry: {
    label: 'Laundry, dry cleaning and cleaning companies', industry: 'home_services', niche: 'cleaning',
    filters: ['["shop"~"^(laundry|dry_cleaning)$"]', '["craft"="cleaning"]'],
  },
  car_dealer: {
    label: 'Car and motorcycle dealers', industry: 'automotive', niche: 'dealer',
    filters: ['["shop"~"^(car|motorcycle)$"]'],
  },
  car_repair: {
    label: 'Car repair and parts', industry: 'automotive', niche: 'repair',
    filters: ['["shop"~"^(car_repair|car_parts|tyres)$"]'],
  },
  fashion: {
    label: 'Clothing, shoes and jewellery', industry: 'retail', niche: 'fashion',
    filters: ['["shop"~"^(clothes|shoes|jewelry|bag|boutique|fashion_accessories|tailor)$"]'],
  },
  furniture_home: {
    label: 'Furniture, decor and home stores', industry: 'retail', niche: 'home',
    filters: ['["shop"~"^(furniture|interior_decoration|kitchen|bathroom_furnishing|bed|carpet|curtain|houseware|lighting)$"]'],
  },
  electronics: {
    label: 'Phones, computers and electronics', industry: 'retail', niche: 'electronics',
    filters: ['["shop"~"^(electronics|computer|mobile_phone|hifi|appliance)$"]'],
  },
  shops_with_website: {
    label: 'Any shop that lists a website', industry: 'retail', niche: null,
    filters: ['["shop"]["website"]', '["shop"]["contact:website"]'],
  },
  makers: {
    label: 'Makers and food or drink brands', industry: 'brands', niche: 'makers',
    filters: ['["craft"~"^(brewery|winery|distillery|confectionery|pottery|jeweller|leather|shoemaker|dressmaker)$"]'],
  },
  manufacturer: {
    label: 'Manufacturers and factories', industry: 'brands', niche: 'manufacturing',
    filters: ['["man_made"="works"]["website"]', '["man_made"="works"]["contact:website"]'],
  },
  creative_individual: {
    label: 'Photographers, artists and creative studios', industry: 'individuals', niche: 'creative',
    filters: ['["craft"~"^(photographer|sculptor|musical_instrument)$"]', '["shop"~"^(photo|photo_studio|tattoo)$"]', '["studio"]'],
  },
  school: {
    label: 'Private schools and training centres', industry: 'education', niche: 'education',
    filters: ['["amenity"~"^(school|college|kindergarten|language_school|music_school|driving_school|training|prep_school)$"]["website"]', '["amenity"~"^(school|college|kindergarten|language_school|music_school|driving_school|training|prep_school)$"]["contact:website"]'],
  },
  nonprofit: {
    label: 'Charities, NGOs and associations', industry: 'organisations', niche: 'nonprofit',
    filters: ['["office"~"^(ngo|association|foundation|charity)$"]'],
  },
  religious: {
    label: 'Churches, mosques and places of worship with a website', industry: 'organisations', niche: 'religious',
    filters: ['["amenity"="place_of_worship"]["website"]', '["amenity"="place_of_worship"]["contact:website"]'],
  },
  company: {
    label: 'Companies (general offices)', industry: 'companies', niche: null,
    filters: ['["office"="company"]'],
  },
} as const satisfies Record<
  string,
  { label: string; industry: string; niche: string | null; filters: readonly string[] }
>

export type PresetId = keyof typeof PRESETS
export const isPresetId = (v: string): v is PresetId => Object.hasOwn(PRESETS, v)