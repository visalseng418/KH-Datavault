import { sql } from 'drizzle-orm';
import { db, closeDatabase } from '@config/database/db';
import { datasetPreviews, datasets, users } from '@config/database/schema';
import logger from '@utils/logger';

async function seed(): Promise<void> {
  logger.info('Seeding database…');

  // --- Users (upsert on googleId — safe to re-run, never overwrites real accounts) ---

  const [alice, bob] = await db
    .insert(users)
    .values([
      {
        email: 'alice@kh-datahub.dev',
        name: 'Alice Sok',
        googleId: 'seed-google-id-0001',
        avatarUrl: null,
        bio: 'Economist at the Royal University of Phnom Penh.',
      },
      {
        email: 'bob@kh-datahub.dev',
        name: 'Bob Chea',
        googleId: 'seed-google-id-0002',
        avatarUrl: null,
        bio: 'Public health researcher focusing on rural Cambodia.',
      },
    ])
    .onConflictDoUpdate({
      target: users.googleId,
      set: { name: sql`excluded.name`, bio: sql`excluded.bio` },
    })
    .returning();

  // --- Datasets (skip on slug conflict — never overwrites real uploads) ---

  const datasetRows = await db
    .insert(datasets)
    .values([
      // Population
      {
        userId: alice.id,
        title: 'Cambodia Population by Province 2024',
        slug: 'cambodia-population-by-province-2024',
        description: 'Provincial population estimates for Cambodia compiled from the 2024 national census. Includes urban/rural split and gender breakdown per province.',
        category: 'population',
        tags: ['cambodia', 'census', 'population', 'province'],
        fileKey: 'datasets/seed/cambodia-population-2024.csv',
        fileName: 'cambodia-population-2024.csv',
        fileSize: 4200,
        fileFormat: 'csv',
        rowCount: 25,
        columnCount: 5,
        downloadCount: 142,
        upvoteCount: 58,
      },
      // Economics
      {
        userId: alice.id,
        title: 'Cambodia GDP Growth 2000–2023',
        slug: 'cambodia-gdp-growth-2000-2023',
        description: 'Annual GDP and GDP growth rate for Cambodia from 2000 to 2023. Sourced from the World Bank Open Data portal.',
        category: 'economics',
        tags: ['cambodia', 'gdp', 'economics', 'world-bank'],
        fileKey: 'datasets/seed/cambodia-gdp-2000-2023.csv',
        fileName: 'cambodia-gdp-2000-2023.csv',
        fileSize: 3100,
        fileFormat: 'csv',
        rowCount: 24,
        columnCount: 4,
        downloadCount: 87,
        upvoteCount: 34,
      },
      // Health
      {
        userId: bob.id,
        title: 'Cambodia Child Malnutrition Survey 2023',
        slug: 'cambodia-child-malnutrition-survey-2023',
        description: 'Survey data on stunting, wasting, and underweight rates among children under 5 across Cambodian provinces. Collected by the Ministry of Health.',
        category: 'health',
        tags: ['cambodia', 'health', 'nutrition', 'children'],
        fileKey: 'datasets/seed/cambodia-malnutrition-2023.xlsx',
        fileName: 'cambodia-malnutrition-2023.xlsx',
        fileSize: 18500,
        fileFormat: 'xlsx',
        rowCount: 210,
        columnCount: 12,
        downloadCount: 203,
        upvoteCount: 91,
      },
      // Education
      {
        userId: bob.id,
        title: 'Cambodia School Enrollment Rates 2015–2023',
        slug: 'cambodia-school-enrollment-2015-2023',
        description: 'Primary, secondary, and tertiary school enrollment rates broken down by province, year, and gender. Source: Ministry of Education.',
        category: 'education',
        tags: ['cambodia', 'education', 'enrollment', 'schools'],
        fileKey: 'datasets/seed/cambodia-enrollment-2015-2023.json',
        fileName: 'cambodia-enrollment-2015-2023.json',
        fileSize: 22000,
        fileFormat: 'json',
        rowCount: 648,
        columnCount: 6,
        downloadCount: 56,
        upvoteCount: 22,
      },
      // Environment
      {
        userId: alice.id,
        title: 'Tonle Sap Lake Water Levels 2010–2024',
        slug: 'tonle-sap-lake-water-levels-2010-2024',
        description: 'Monthly water level measurements for Tonle Sap Lake from 2010 to 2024. Includes wet and dry season readings from the Mekong River Commission.',
        category: 'environment',
        tags: ['tonle-sap', 'water', 'environment', 'mekong'],
        fileKey: 'datasets/seed/tonle-sap-water-levels.csv',
        fileName: 'tonle-sap-water-levels.csv',
        fileSize: 9800,
        fileFormat: 'csv',
        rowCount: 180,
        columnCount: 4,
        downloadCount: 321,
        upvoteCount: 147,
      },
      // Agriculture
      {
        userId: bob.id,
        title: 'Cambodia Rice Production by Province 2022',
        slug: 'cambodia-rice-production-by-province-2022',
        description: 'Wet season and dry season rice production in tonnes per province for 2022. Includes planted area and yield per hectare.',
        category: 'agriculture',
        tags: ['cambodia', 'rice', 'agriculture', 'province'],
        fileKey: 'datasets/seed/cambodia-rice-2022.csv',
        fileName: 'cambodia-rice-2022.csv',
        fileSize: 5600,
        fileFormat: 'csv',
        rowCount: 50,
        columnCount: 7,
        downloadCount: 178,
        upvoteCount: 73,
      },
      // Infrastructure (Parquet — no preview rows)
      {
        userId: alice.id,
        title: 'Phnom Penh Road Network Dataset 2023',
        slug: 'phnom-penh-road-network-2023',
        description: 'GIS-derived road network data for Phnom Penh including road type, length, and condition ratings. Originally exported from OpenStreetMap.',
        category: 'infrastructure',
        tags: ['phnom-penh', 'roads', 'gis', 'infrastructure'],
        fileKey: 'datasets/seed/pp-road-network-2023.parquet',
        fileName: 'pp-road-network-2023.parquet',
        fileSize: 1240000,
        fileFormat: 'parquet',
        rowCount: null,
        columnCount: null,
        downloadCount: 44,
        upvoteCount: 19,
      },
      // Health (private — should NOT appear in public listing)
      {
        userId: bob.id,
        title: 'Internal Health Survey Draft',
        slug: 'internal-health-survey-draft',
        description: 'Draft survey — not ready for public release.',
        category: 'health',
        tags: ['draft'],
        fileKey: 'datasets/seed/internal-draft.csv',
        fileName: 'internal-draft.csv',
        fileSize: 1200,
        fileFormat: 'csv',
        rowCount: 10,
        columnCount: 3,
        isPublic: false,
      },
    ])
    .onConflictDoNothing()
    .returning();

  // --- Previews (only for datasets that were just inserted) -------------------

  if (datasetRows.length === 0) {
    logger.info('All seed datasets already exist — skipping previews');
    return;
  }

  // Match by slug so partial runs work regardless of insert order.
  const bySlug = Object.fromEntries(datasetRows.map((d) => [d.slug, d]));

  // Each entry carries its slug as a key; we filter to only newly inserted datasets,
  // then map to strip the slug and inject the real datasetId (always a string here).
  const previewDefs: Array<{
    slug: string;
    headers: string[];
    rows: Record<string, unknown>[];
    columnTypes: Record<string, string>;
    nullCounts: Record<string, number>;
  }> = [
    {
      slug: 'cambodia-population-by-province-2024',
      headers: ['province', 'population', 'urban', 'rural', 'year'],
      rows: [
        { province: 'Phnom Penh', population: 2129000, urban: 2010000, rural: 119000, year: 2024 },
        { province: 'Siem Reap',  population: 1080000, urban: 243000,  rural: 837000, year: 2024 },
        { province: 'Battambang', population: 1068000, urban: 185000,  rural: 883000, year: 2024 },
      ],
      columnTypes: { province: 'string', population: 'number', urban: 'number', rural: 'number', year: 'number' },
      nullCounts:  { province: 0, population: 0, urban: 0, rural: 0, year: 0 },
    },
    {
      slug: 'cambodia-gdp-growth-2000-2023',
      headers: ['year', 'gdp_usd_billion', 'growth_rate_pct', 'gdp_per_capita_usd'],
      rows: [
        { year: 2020, gdp_usd_billion: 26.7, growth_rate_pct: -3.1, gdp_per_capita_usd: 1594 },
        { year: 2021, gdp_usd_billion: 26.9, growth_rate_pct:  3.0, gdp_per_capita_usd: 1586 },
        { year: 2022, gdp_usd_billion: 29.9, growth_rate_pct:  5.2, gdp_per_capita_usd: 1745 },
        { year: 2023, gdp_usd_billion: 31.8, growth_rate_pct:  5.8, gdp_per_capita_usd: 1836 },
      ],
      columnTypes: { year: 'number', gdp_usd_billion: 'number', growth_rate_pct: 'number', gdp_per_capita_usd: 'number' },
      nullCounts:  { year: 0, gdp_usd_billion: 0, growth_rate_pct: 0, gdp_per_capita_usd: 0 },
    },
    {
      slug: 'cambodia-child-malnutrition-survey-2023',
      headers: ['province', 'stunting_pct', 'wasting_pct', 'underweight_pct', 'sample_size', 'year'],
      rows: [
        { province: 'Phnom Penh',     stunting_pct: 14.2, wasting_pct: 6.1,  underweight_pct: 11.3, sample_size: 480, year: 2023 },
        { province: 'Kampong Cham',   stunting_pct: 28.7, wasting_pct: 9.3,  underweight_pct: 22.1, sample_size: 390, year: 2023 },
        { province: 'Preah Vihear',   stunting_pct: 36.1, wasting_pct: 12.4, underweight_pct: 29.8, sample_size: 210, year: 2023 },
      ],
      columnTypes: { province: 'string', stunting_pct: 'number', wasting_pct: 'number', underweight_pct: 'number', sample_size: 'number', year: 'number' },
      nullCounts:  { province: 0, stunting_pct: 0, wasting_pct: 0, underweight_pct: 0, sample_size: 0, year: 0 },
    },
    {
      slug: 'cambodia-school-enrollment-2015-2023',
      headers: ['province', 'year', 'level', 'enrollment_rate_pct', 'gender'],
      rows: [
        { province: 'Phnom Penh', year: 2023, level: 'primary',   enrollment_rate_pct: 98.2, gender: 'all' },
        { province: 'Phnom Penh', year: 2023, level: 'secondary', enrollment_rate_pct: 76.4, gender: 'all' },
        { province: 'Siem Reap',  year: 2023, level: 'primary',   enrollment_rate_pct: 94.7, gender: 'all' },
      ],
      columnTypes: { province: 'string', year: 'number', level: 'string', enrollment_rate_pct: 'number', gender: 'string' },
      nullCounts:  { province: 0, year: 0, level: 0, enrollment_rate_pct: 0, gender: 0 },
    },
    {
      slug: 'tonle-sap-lake-water-levels-2010-2024',
      headers: ['year', 'month', 'water_level_m', 'season'],
      rows: [
        { year: 2024, month: 'Jan', water_level_m: 1.8, season: 'dry' },
        { year: 2024, month: 'Jun', water_level_m: 4.2, season: 'wet' },
        { year: 2024, month: 'Oct', water_level_m: 9.1, season: 'wet' },
        { year: 2024, month: 'Dec', water_level_m: 3.1, season: 'dry' },
      ],
      columnTypes: { year: 'number', month: 'string', water_level_m: 'number', season: 'string' },
      nullCounts:  { year: 0, month: 0, water_level_m: 0, season: 0 },
    },
    {
      slug: 'cambodia-rice-production-by-province-2022',
      headers: ['province', 'wet_season_tonnes', 'dry_season_tonnes', 'area_ha', 'yield_t_per_ha', 'year'],
      rows: [
        { province: 'Battambang',   wet_season_tonnes: 412000, dry_season_tonnes: 198000, area_ha: 148000, yield_t_per_ha: 4.1, year: 2022 },
        { province: 'Kampong Thom', wet_season_tonnes: 387000, dry_season_tonnes: 94000,  area_ha: 139000, yield_t_per_ha: 3.5, year: 2022 },
        { province: 'Takeo',        wet_season_tonnes: 298000, dry_season_tonnes: 211000, area_ha: 118000, yield_t_per_ha: 4.3, year: 2022 },
      ],
      columnTypes: { province: 'string', wet_season_tonnes: 'number', dry_season_tonnes: 'number', area_ha: 'number', yield_t_per_ha: 'number', year: 'number' },
      nullCounts:  { province: 0, wet_season_tonnes: 0, dry_season_tonnes: 0, area_ha: 0, yield_t_per_ha: 0, year: 0 },
    },
  ];

  const previewValues = previewDefs
    .filter((p) => bySlug[p.slug] !== undefined)
    .map(({ slug, ...preview }) => ({ datasetId: bySlug[slug]!.id, ...preview }));

  if (previewValues.length > 0) {
    await db.insert(datasetPreviews).values(previewValues).onConflictDoNothing();
  }

  logger.info('Seed complete', {
    usersUpserted: 2,
    datasetsInserted: datasetRows.length,
    previewsInserted: previewValues.length,
  });
}

seed()
  .catch((error) => {
    logger.error('Seed failed', {
      error: error instanceof Error ? error.message : String(error),
    });
    process.exitCode = 1;
  })
  .finally(() => closeDatabase());
