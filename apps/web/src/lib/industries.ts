const LABELS: Record<string, string> = {
  healthcare: 'Health',
  health_beauty: 'Beauty and fitness',
  hospitality: 'Food, travel and events',
  professional_services: 'Professional services',
  real_estate: 'Property',
  home_services: 'Trades and home services',
  automotive: 'Cars',
  retail: 'Shops',
  brands: 'Brands and makers',
  individuals: 'Individuals and studios',
  education: 'Education',
  organisations: 'Organisations',
  companies: 'Companies',
}

export const industryLabel = (industry: string): string => LABELS[industry] ?? industry.replace(/_/g, ' ')
