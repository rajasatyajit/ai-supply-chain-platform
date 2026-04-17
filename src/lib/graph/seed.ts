import type { GraphNode, GraphEdge } from './types';
import { logisticsGraph } from './graph';

// ─── Helper ───────────────────────────────────────────────────────────────────
function port(id: string, name: string, lat: number, lng: number, region: string, country: string, cap: number, util: number, cong: number, proc: number, status: GraphNode['status'] = 'operational'): GraphNode {
  return { id, type: 'seaport', name, lat, lng, region, country, status, congestionLevel: cong, processingTimeHours: proc, capacity: cap, utilization: util, metadata: {} };
}
function air(id: string, name: string, lat: number, lng: number, region: string, country: string, iata: string, cap: number, util: number, cong: number, proc: number): GraphNode {
  return { id, type: 'airport', name, lat, lng, region, country, status: 'operational', congestionLevel: cong, processingTimeHours: proc, capacity: cap, utilization: util, metadata: { iata } };
}
function rail(id: string, name: string, lat: number, lng: number, region: string, country: string, cap: number, util: number, cong: number): GraphNode {
  return { id, type: 'rail_terminal', name, lat, lng, region, country, status: 'operational', congestionLevel: cong, processingTimeHours: 8, capacity: cap, utilization: util, metadata: {} };
}
function dc(id: string, name: string, lat: number, lng: number, region: string, country: string, cap: number, util: number, cong: number): GraphNode {
  return { id, type: 'distribution_center', name, lat, lng, region, country, status: 'operational', congestionLevel: cong, processingTimeHours: 12, capacity: cap, utilization: util, metadata: {} };
}
function wh(id: string, name: string, lat: number, lng: number, region: string, country: string, cap: number, util: number): GraphNode {
  return { id, type: 'warehouse', name, lat, lng, region, country, status: 'operational', congestionLevel: 0.2, processingTimeHours: 6, capacity: cap, utilization: util, metadata: {} };
}
function factory(id: string, name: string, lat: number, lng: number, region: string, country: string, cap: number, util: number): GraphNode {
  return { id, type: 'factory', name, lat, lng, region, country, status: 'operational', congestionLevel: 0.3, processingTimeHours: 48, capacity: cap, utilization: util, metadata: {} };
}
function granary(id: string, name: string, lat: number, lng: number, region: string, country: string, cap: number, util: number): GraphNode {
  return { id, type: 'granary', name, lat, lng, region, country, status: 'operational', congestionLevel: 0.15, processingTimeHours: 24, capacity: cap, utilization: util, metadata: {} };
}
function mfg(id: string, name: string, lat: number, lng: number, region: string, country: string, cap: number, util: number): GraphNode {
  return { id, type: 'manufacturing_hub', name, lat, lng, region, country, status: 'operational', congestionLevel: 0.35, processingTimeHours: 36, capacity: cap, utilization: util, metadata: {} };
}
function inland(id: string, name: string, lat: number, lng: number, region: string, country: string, cap: number, util: number): GraphNode {
  return { id, type: 'inland_port', name, lat, lng, region, country, status: 'operational', congestionLevel: 0.25, processingTimeHours: 16, capacity: cap, utilization: util, metadata: {} };
}
function border(id: string, name: string, lat: number, lng: number, region: string, country: string, cap: number, util: number): GraphNode {
  return { id, type: 'border_crossing', name, lat, lng, region, country, status: 'operational', congestionLevel: 0.4, processingTimeHours: 12, capacity: cap, utilization: util, metadata: {} };
}

function edge(id: string, from: string, to: string, mode: GraphEdge['mode'], distKm: number, durH: number, costUsd: number, rel: number, cong: number, risk: number, cap: number, disruptions: string[] = []): GraphEdge {
  return { id, fromNodeId: from, toNodeId: to, mode, distanceKm: distKm, baseDurationHours: durH, currentDurationHours: durH, baseCostUsd: costUsd, currentCostUsd: costUsd, reliability: rel, congestionLevel: cong, riskScore: risk, capacity: cap, activeDisruptions: disruptions, metadata: {} };
}

// ─── NODES (250+) ─────────────────────────────────────────────────────────────

const SEED_NODES: GraphNode[] = [
  // ═══════════════════════════════════════════════════════════════════════════
  // SEAPORTS (85)
  // ═══════════════════════════════════════════════════════════════════════════

  // East Asia
  port('port-shanghai', 'Port of Shanghai', 31.23, 121.47, 'East Asia', 'China', 47000000, 0.78, 0.6, 24),
  port('port-singapore', 'Port of Singapore', 1.26, 103.84, 'Southeast Asia', 'Singapore', 37000000, 0.82, 0.45, 18),
  port('port-ningbo', 'Port of Ningbo-Zhoushan', 29.87, 121.55, 'East Asia', 'China', 31000000, 0.75, 0.55, 22),
  port('port-shenzhen', 'Port of Shenzhen', 22.49, 113.96, 'East Asia', 'China', 27000000, 0.8, 0.58, 20),
  port('port-guangzhou', 'Port of Guangzhou', 23.06, 113.38, 'East Asia', 'China', 23000000, 0.72, 0.5, 22),
  port('port-busan', 'Port of Busan', 35.1, 129.04, 'East Asia', 'South Korea', 22000000, 0.73, 0.4, 20),
  port('port-qingdao', 'Port of Qingdao', 36.07, 120.38, 'East Asia', 'China', 22000000, 0.7, 0.48, 24),
  port('port-tianjin', 'Port of Tianjin', 38.98, 117.72, 'East Asia', 'China', 20000000, 0.68, 0.52, 26),
  port('port-hongkong', 'Port of Hong Kong', 22.29, 114.15, 'East Asia', 'China', 17500000, 0.65, 0.42, 18),
  port('port-kaohsiung', 'Port of Kaohsiung', 22.62, 120.28, 'East Asia', 'Taiwan', 9700000, 0.7, 0.35, 20),
  port('port-tokyo', 'Port of Tokyo', 35.63, 139.77, 'East Asia', 'Japan', 4500000, 0.65, 0.3, 18),
  port('port-yokohama', 'Port of Yokohama', 35.44, 139.65, 'East Asia', 'Japan', 2900000, 0.62, 0.28, 20),
  port('port-kobe', 'Port of Kobe', 34.67, 135.2, 'East Asia', 'Japan', 2800000, 0.6, 0.25, 18),
  port('port-nagoya', 'Port of Nagoya', 35.05, 136.88, 'East Asia', 'Japan', 2700000, 0.68, 0.3, 20),
  port('port-dalian', 'Port of Dalian', 38.92, 121.64, 'East Asia', 'China', 8700000, 0.62, 0.4, 24),
  port('port-xiamen', 'Port of Xiamen', 24.45, 118.08, 'East Asia', 'China', 11700000, 0.65, 0.42, 22),

  // Southeast Asia
  port('port-tanjungpelepas', 'Port of Tanjung Pelepas', 1.36, 103.55, 'Southeast Asia', 'Malaysia', 11000000, 0.72, 0.38, 18),
  port('port-portklang', 'Port Klang', 3.0, 101.39, 'Southeast Asia', 'Malaysia', 13000000, 0.74, 0.42, 20),
  port('port-laemchabang', 'Laem Chabang Port', 13.08, 100.88, 'Southeast Asia', 'Thailand', 8600000, 0.7, 0.4, 22),
  port('port-hochiminh', 'Cat Lai Port', 10.76, 106.75, 'Southeast Asia', 'Vietnam', 7500000, 0.78, 0.55, 28),
  port('port-haiphong', 'Hai Phong Port', 20.86, 106.68, 'Southeast Asia', 'Vietnam', 5200000, 0.72, 0.48, 26),
  port('port-jakarta', 'Tanjung Priok Port', -6.1, 106.88, 'Southeast Asia', 'Indonesia', 7600000, 0.68, 0.5, 30),
  port('port-manila', 'Port of Manila', 14.58, 120.96, 'Southeast Asia', 'Philippines', 5400000, 0.72, 0.55, 32),

  // South Asia
  port('port-mumbai', 'Nhava Sheva Port (JNPT)', 18.95, 72.95, 'South Asia', 'India', 5500000, 0.8, 0.65, 36),
  port('port-mundra', 'Mundra Port', 22.73, 69.72, 'South Asia', 'India', 6300000, 0.72, 0.45, 28),
  port('port-chennai', 'Chennai Port', 13.1, 80.29, 'South Asia', 'India', 1500000, 0.68, 0.5, 32),
  port('port-colombo', 'Port of Colombo', 6.94, 79.85, 'South Asia', 'Sri Lanka', 7200000, 0.7, 0.42, 24),
  port('port-chittagong', 'Port of Chittagong', 22.33, 91.8, 'South Asia', 'Bangladesh', 3100000, 0.78, 0.6, 40, 'congested'),
  port('port-karachi', 'Port of Karachi', 24.84, 67.0, 'South Asia', 'Pakistan', 2000000, 0.65, 0.55, 36),

  // Middle East
  port('port-dubai', 'Jebel Ali Port', 25.01, 55.06, 'Middle East', 'UAE', 19000000, 0.65, 0.3, 16),
  port('port-khorfahkan', 'Khor Fakkan Port', 25.34, 56.35, 'Middle East', 'UAE', 3500000, 0.55, 0.25, 18),
  port('port-salalah', 'Port of Salalah', 16.94, 54.0, 'Middle East', 'Oman', 4000000, 0.6, 0.3, 20),
  port('port-jeddah', 'Jeddah Islamic Port', 21.45, 39.17, 'Middle East', 'Saudi Arabia', 5000000, 0.65, 0.4, 24),
  port('port-dammam', 'King Abdulaziz Port (Dammam)', 26.47, 50.22, 'Middle East', 'Saudi Arabia', 2000000, 0.6, 0.35, 28),
  port('port-hamad', 'Hamad Port', 25.26, 51.59, 'Middle East', 'Qatar', 2500000, 0.55, 0.25, 18),

  // Europe
  port('port-rotterdam', 'Port of Rotterdam', 51.95, 4.14, 'Western Europe', 'Netherlands', 14500000, 0.71, 0.35, 20),
  port('port-antwerp', 'Port of Antwerp-Bruges', 51.27, 4.34, 'Western Europe', 'Belgium', 12000000, 0.72, 0.38, 22),
  port('port-hamburg', 'Port of Hamburg', 53.54, 9.93, 'Western Europe', 'Germany', 8700000, 0.69, 0.38, 22),
  port('port-bremerhaven', 'Port of Bremerhaven', 53.55, 8.58, 'Western Europe', 'Germany', 5500000, 0.65, 0.3, 20),
  port('port-valencia', 'Port of Valencia', 39.44, -0.33, 'Southern Europe', 'Spain', 5600000, 0.68, 0.32, 22),
  port('port-algeciras', 'Port of Algeciras', 36.13, -5.44, 'Southern Europe', 'Spain', 5100000, 0.62, 0.3, 20),
  port('port-barcelona', 'Port of Barcelona', 41.35, 2.16, 'Southern Europe', 'Spain', 3500000, 0.65, 0.3, 22),
  port('port-piraeus', 'Port of Piraeus', 37.94, 23.64, 'Southern Europe', 'Greece', 5400000, 0.7, 0.35, 22),
  port('port-felixstowe', 'Port of Felixstowe', 51.96, 1.33, 'Western Europe', 'United Kingdom', 3800000, 0.68, 0.35, 24),
  port('port-lehavre', 'Port of Le Havre', 49.49, 0.11, 'Western Europe', 'France', 2900000, 0.62, 0.3, 22),
  port('port-genoa', 'Port of Genoa', 44.41, 8.93, 'Southern Europe', 'Italy', 2600000, 0.65, 0.35, 24),
  port('port-gioia-tauro', 'Port of Gioia Tauro', 38.43, 15.9, 'Southern Europe', 'Italy', 3200000, 0.6, 0.28, 20),
  port('port-gdansk', 'Port of Gdansk', 54.38, 18.64, 'Eastern Europe', 'Poland', 2100000, 0.72, 0.3, 22),
  port('port-gothenburg', 'Port of Gothenburg', 57.69, 11.94, 'Northern Europe', 'Sweden', 800000, 0.6, 0.2, 18),
  port('port-stpetersburg', 'Port of Saint Petersburg', 59.9, 30.26, 'Eastern Europe', 'Russia', 2100000, 0.55, 0.4, 30, 'degraded'),

  // North America
  port('port-losangeles', 'Port of Los Angeles', 33.74, -118.27, 'North America', 'United States', 9500000, 0.68, 0.55, 28),
  port('port-longbeach', 'Port of Long Beach', 33.76, -118.21, 'North America', 'United States', 8100000, 0.7, 0.5, 26),
  port('port-newyork', 'Port of New York and New Jersey', 40.67, -74.04, 'North America', 'United States', 7500000, 0.72, 0.48, 26),
  port('port-savannah', 'Port of Savannah', 32.08, -81.08, 'North America', 'United States', 5600000, 0.7, 0.4, 24),
  port('port-houston', 'Port of Houston', 29.73, -95.26, 'North America', 'United States', 3500000, 0.65, 0.42, 26),
  port('port-vancouver', 'Port of Vancouver', 49.29, -123.1, 'North America', 'Canada', 3600000, 0.68, 0.4, 24),
  port('port-montreal', 'Port of Montreal', 45.56, -73.53, 'North America', 'Canada', 1700000, 0.6, 0.3, 26),
  port('port-charleston', 'Port of Charleston', 32.79, -79.92, 'North America', 'United States', 2700000, 0.65, 0.35, 24),
  port('port-oakland', 'Port of Oakland', 37.8, -122.32, 'North America', 'United States', 2500000, 0.62, 0.38, 26),
  port('port-seattle', 'Port of Seattle-Tacoma', 47.58, -122.35, 'North America', 'United States', 3300000, 0.65, 0.4, 24),
  port('port-manzanillo-mx', 'Port of Manzanillo', 19.05, -104.32, 'Central America', 'Mexico', 3300000, 0.7, 0.45, 28),
  port('port-colon', 'Port of Colon', 9.36, -79.9, 'Central America', 'Panama', 4200000, 0.72, 0.35, 20),

  // South America
  port('port-santos', 'Port of Santos', -23.96, -46.3, 'South America', 'Brazil', 4200000, 0.72, 0.5, 30),
  port('port-cartagena', 'Port of Cartagena', 10.39, -75.52, 'South America', 'Colombia', 3300000, 0.68, 0.4, 24),
  port('port-callao', 'Port of Callao', -12.05, -77.15, 'South America', 'Peru', 2500000, 0.65, 0.4, 28),
  port('port-buenosaires', 'Port of Buenos Aires', -34.6, -58.37, 'South America', 'Argentina', 1800000, 0.62, 0.42, 30),
  port('port-sanantonio', 'Port of San Antonio', -33.6, -71.6, 'South America', 'Chile', 1800000, 0.6, 0.3, 26),
  port('port-guayaquil', 'Port of Guayaquil', -2.2, -79.9, 'South America', 'Ecuador', 1900000, 0.65, 0.35, 28),

  // Africa
  port('port-tangier', 'Tanger Med Port', 35.87, -5.5, 'North Africa', 'Morocco', 7200000, 0.72, 0.35, 20),
  port('port-durban', 'Port of Durban', -29.87, 31.04, 'Sub-Saharan Africa', 'South Africa', 2900000, 0.68, 0.45, 32),
  port('port-capetown', 'Port of Cape Town', -33.9, 18.44, 'Sub-Saharan Africa', 'South Africa', 800000, 0.55, 0.3, 28),
  port('port-lagos', 'Apapa/Tin Can Port', 6.43, 3.37, 'West Africa', 'Nigeria', 1500000, 0.7, 0.6, 40, 'congested'),
  port('port-mombasa', 'Port of Mombasa', -4.04, 39.66, 'East Africa', 'Kenya', 1400000, 0.72, 0.5, 36),
  port('port-djibouti', 'Port of Djibouti', 11.59, 43.14, 'East Africa', 'Djibouti', 1000000, 0.65, 0.4, 28),
  port('port-daressalaam', 'Port of Dar es Salaam', -6.83, 39.28, 'East Africa', 'Tanzania', 900000, 0.68, 0.52, 36),
  port('port-portsudan', 'Port Sudan', 19.6, 37.2, 'East Africa', 'Sudan', 600000, 0.45, 0.55, 42, 'degraded'),
  port('port-abidjan', 'Port of Abidjan', 5.3, -4.02, 'West Africa', 'Ivory Coast', 800000, 0.62, 0.4, 32),
  port('port-tema', 'Port of Tema', 5.63, -0.02, 'West Africa', 'Ghana', 1000000, 0.65, 0.45, 34),

  // Oceania
  port('port-melbourne', 'Port of Melbourne', -37.83, 144.92, 'Oceania', 'Australia', 2800000, 0.65, 0.3, 22),
  port('port-sydney', 'Port Botany (Sydney)', -33.97, 151.22, 'Oceania', 'Australia', 2600000, 0.62, 0.28, 22),
  port('port-brisbane', 'Port of Brisbane', -27.38, 153.17, 'Oceania', 'Australia', 1300000, 0.58, 0.25, 24),
  port('port-tauranga', 'Port of Tauranga', -37.65, 176.18, 'Oceania', 'New Zealand', 1200000, 0.6, 0.2, 20),

  // ═══════════════════════════════════════════════════════════════════════════
  // AIRPORTS — cargo hubs (32)
  // ═══════════════════════════════════════════════════════════════════════════
  air('air-hongkong', 'Hong Kong International Airport', 22.31, 113.91, 'East Asia', 'China', 'HKG', 5000000, 0.75, 0.5, 6),
  air('air-memphis', 'Memphis International Airport', 35.04, -89.98, 'North America', 'United States', 'MEM', 4500000, 0.7, 0.4, 4),
  air('air-shanghai-pu', 'Shanghai Pudong International Airport', 31.14, 121.81, 'East Asia', 'China', 'PVG', 3800000, 0.72, 0.48, 6),
  air('air-incheon', 'Incheon International Airport', 37.46, 126.44, 'East Asia', 'South Korea', 'ICN', 3000000, 0.68, 0.38, 5),
  air('air-anchorage', 'Ted Stevens Anchorage International Airport', 61.17, -150.0, 'North America', 'United States', 'ANC', 2800000, 0.55, 0.3, 4),
  air('air-dubai', 'Dubai World Central / Al Maktoum', 24.9, 55.16, 'Middle East', 'UAE', 'DWC', 3000000, 0.6, 0.3, 5),
  air('air-louisville', 'Louisville Muhammad Ali International Airport', 38.17, -85.74, 'North America', 'United States', 'SDF', 2700000, 0.65, 0.35, 4),
  air('air-frankfurt', 'Frankfurt Airport', 50.03, 8.57, 'Western Europe', 'Germany', 'FRA', 2200000, 0.65, 0.35, 5),
  air('air-tokyo-narita', 'Narita International Airport', 35.77, 140.39, 'East Asia', 'Japan', 'NRT', 2100000, 0.6, 0.3, 5),
  air('air-taipei', 'Taiwan Taoyuan International Airport', 25.08, 121.23, 'East Asia', 'Taiwan', 'TPE', 2300000, 0.65, 0.35, 5),
  air('air-doha', 'Hamad International Airport', 25.27, 51.61, 'Middle East', 'Qatar', 'DOH', 2500000, 0.58, 0.28, 5),
  air('air-london', 'London Heathrow Airport', 51.47, -0.46, 'Western Europe', 'United Kingdom', 'LHR', 1900000, 0.72, 0.42, 6),
  air('air-amsterdam', 'Amsterdam Schiphol Airport', 52.31, 4.77, 'Western Europe', 'Netherlands', 'AMS', 1700000, 0.65, 0.35, 5),
  air('air-paris', 'Paris Charles de Gaulle Airport', 49.01, 2.55, 'Western Europe', 'France', 'CDG', 2100000, 0.62, 0.35, 5),
  air('air-losangeles', 'Los Angeles International Airport', 33.94, -118.41, 'North America', 'United States', 'LAX', 2400000, 0.68, 0.4, 5),
  air('air-chicago', "O'Hare International Airport", 41.98, -87.9, 'North America', 'United States', 'ORD', 1800000, 0.62, 0.38, 5),
  air('air-miami', 'Miami International Airport', 25.79, -80.29, 'North America', 'United States', 'MIA', 2500000, 0.7, 0.4, 5),
  air('air-singapore', 'Singapore Changi Airport', 1.36, 103.99, 'Southeast Asia', 'Singapore', 'SIN', 2100000, 0.68, 0.35, 5),
  air('air-mumbai', 'Chhatrapati Shivaji Maharaj International Airport', 19.09, 72.87, 'South Asia', 'India', 'BOM', 950000, 0.72, 0.5, 6),
  air('air-delhi', 'Indira Gandhi International Airport', 28.56, 77.1, 'South Asia', 'India', 'DEL', 1100000, 0.7, 0.48, 6),
  air('air-guangzhou', 'Guangzhou Baiyun International Airport', 23.39, 113.3, 'East Asia', 'China', 'CAN', 1900000, 0.65, 0.42, 5),
  air('air-istanbul', 'Istanbul Airport', 41.26, 28.74, 'Southern Europe', 'Turkey', 'IST', 1400000, 0.6, 0.35, 5),
  air('air-bangalore', 'Kempegowda International Airport', 13.2, 77.71, 'South Asia', 'India', 'BLR', 400000, 0.58, 0.35, 6),
  air('air-saopaulo', 'Guarulhos International Airport', -23.43, -46.47, 'South America', 'Brazil', 'GRU', 600000, 0.62, 0.38, 6),
  air('air-johannesburg', 'O.R. Tambo International Airport', -26.14, 28.24, 'Sub-Saharan Africa', 'South Africa', 'JNB', 400000, 0.55, 0.3, 6),
  air('air-sydney', 'Sydney Kingsford Smith Airport', -33.95, 151.18, 'Oceania', 'Australia', 'SYD', 600000, 0.58, 0.28, 5),
  air('air-bangkok', 'Suvarnabhumi Airport', 13.69, 100.75, 'Southeast Asia', 'Thailand', 'BKK', 1400000, 0.65, 0.4, 5),
  air('air-kualalumpur', 'Kuala Lumpur International Airport', 2.75, 101.71, 'Southeast Asia', 'Malaysia', 'KUL', 700000, 0.55, 0.3, 5),
  air('air-nairobi', 'Jomo Kenyatta International Airport', -1.32, 36.93, 'East Africa', 'Kenya', 'NBO', 350000, 0.6, 0.35, 6),
  air('air-addisababa', 'Bole International Airport', 8.98, 38.8, 'East Africa', 'Ethiopia', 'ADD', 450000, 0.65, 0.4, 6),
  air('air-dubai-intl', 'Dubai International Airport', 25.25, 55.36, 'Middle East', 'UAE', 'DXB', 2700000, 0.72, 0.45, 5),
  air('air-jeddah', 'King Abdulaziz International Airport', 21.68, 39.16, 'Middle East', 'Saudi Arabia', 'JED', 400000, 0.5, 0.3, 6),

  // ═══════════════════════════════════════════════════════════════════════════
  // RAIL TERMINALS (18)
  // ═══════════════════════════════════════════════════════════════════════════
  rail('rail-zhengzhou', 'Zhengzhou International Hub', 34.75, 113.65, 'East Asia', 'China', 800000, 0.7, 0.35),
  rail('rail-chengdu', 'Chengdu International Railway Port', 30.57, 104.07, 'East Asia', 'China', 600000, 0.65, 0.3),
  rail('rail-xian', "Xi'an International Port", 34.26, 108.94, 'East Asia', 'China', 500000, 0.6, 0.28),
  rail('rail-duisburg', 'Duisburg Intermodal Terminal', 51.43, 6.76, 'Western Europe', 'Germany', 400000, 0.65, 0.3),
  rail('rail-lodz', 'Lodz Intermodal Terminal', 51.77, 19.46, 'Eastern Europe', 'Poland', 200000, 0.55, 0.25),
  rail('rail-moscow', 'Moscow Freight Terminal', 55.75, 37.62, 'Eastern Europe', 'Russia', 350000, 0.52, 0.4),
  rail('rail-chicago', 'Chicago Intermodal BNSF', 41.81, -87.75, 'North America', 'United States', 500000, 0.62, 0.35),
  rail('rail-kansascity', 'Kansas City Intermodal', 39.1, -94.58, 'North America', 'United States', 300000, 0.55, 0.3),
  rail('rail-transib-novosibirsk', 'Novosibirsk Trans-Siberian Hub', 55.03, 82.92, 'Central Asia', 'Russia', 250000, 0.48, 0.35),
  rail('rail-mumbai-ct', 'Mumbai Container Terminal Rail', 19.0, 72.86, 'South Asia', 'India', 200000, 0.7, 0.45),
  rail('rail-delhi-ct', 'Tughlakabad Container Depot', 28.5, 77.28, 'South Asia', 'India', 250000, 0.68, 0.42),
  rail('rail-mombasa', 'Mombasa SGR Terminal', -4.05, 39.62, 'East Africa', 'Kenya', 100000, 0.6, 0.35),
  rail('rail-nairobi', 'Nairobi SGR Terminal', -1.34, 36.85, 'East Africa', 'Kenya', 100000, 0.58, 0.3),
  rail('rail-dallas', 'Dallas Intermodal Terminal', 32.75, -96.82, 'North America', 'United States', 350000, 0.58, 0.3),
  rail('rail-hamburg', 'Hamburg Altenwerder Rail Terminal', 53.5, 9.93, 'Western Europe', 'Germany', 300000, 0.6, 0.28),
  rail('rail-madrid', 'Madrid Abronigal Terminal', 40.39, -3.65, 'Southern Europe', 'Spain', 200000, 0.55, 0.25),
  rail('rail-istanbul', 'Marmaray Rail Terminal', 41.0, 29.01, 'Southern Europe', 'Turkey', 150000, 0.5, 0.35),
  rail('rail-perth', 'Perth Intermodal Terminal', -31.94, 115.97, 'Oceania', 'Australia', 150000, 0.45, 0.2),

  // ═══════════════════════════════════════════════════════════════════════════
  // DISTRIBUTION CENTERS (18)
  // ═══════════════════════════════════════════════════════════════════════════
  dc('dc-chicago', 'Chicago Logistics Hub', 41.88, -87.63, 'North America', 'United States', 1000000, 0.6, 0.3),
  dc('dc-shenzhen', 'Shenzhen Distribution Center', 22.54, 114.06, 'East Asia', 'China', 2000000, 0.8, 0.5),
  dc('dc-amsterdam', 'Amsterdam Schiphol Logistics Park', 52.3, 4.77, 'Western Europe', 'Netherlands', 800000, 0.65, 0.3),
  dc('dc-dubai', 'Dubai Logistics City (DWC)', 24.88, 55.16, 'Middle East', 'UAE', 1200000, 0.58, 0.25),
  dc('dc-tokyo', 'Tokyo Bay Distribution Center', 35.65, 139.78, 'East Asia', 'Japan', 600000, 0.7, 0.35),
  dc('dc-losangeles', 'Inland Empire Distribution Hub', 34.0, -117.4, 'North America', 'United States', 1500000, 0.72, 0.4),
  dc('dc-atlanta', 'Atlanta Logistics Hub', 33.64, -84.44, 'North America', 'United States', 900000, 0.65, 0.3),
  dc('dc-dallas', 'DFW Distribution Center', 32.9, -97.04, 'North America', 'United States', 700000, 0.6, 0.28),
  dc('dc-mumbai', 'Mumbai Distribution Park', 19.12, 72.88, 'South Asia', 'India', 400000, 0.72, 0.5),
  dc('dc-singapore', 'Singapore Logistics Hub', 1.32, 103.7, 'Southeast Asia', 'Singapore', 900000, 0.7, 0.35),
  dc('dc-shanghai', 'Shanghai Waigaoqiao Free Trade Zone', 31.35, 121.58, 'East Asia', 'China', 1800000, 0.75, 0.45),
  dc('dc-saopaulo', 'Sao Paulo Logistics Center', -23.55, -46.58, 'South America', 'Brazil', 500000, 0.65, 0.4),
  dc('dc-johannesburg', 'Johannesburg City Deep', -26.22, 28.07, 'Sub-Saharan Africa', 'South Africa', 300000, 0.58, 0.35),
  dc('dc-london', 'London Gateway Logistics Park', 51.51, 0.46, 'Western Europe', 'United Kingdom', 600000, 0.62, 0.3),
  dc('dc-panama', 'Panama Pacific Logistics Park', 8.94, -79.6, 'Central America', 'Panama', 400000, 0.6, 0.3),
  dc('dc-bangkok', 'Bangkok Lat Krabang ICD', 13.73, 100.77, 'Southeast Asia', 'Thailand', 500000, 0.68, 0.4),
  dc('dc-melbourne', 'Melbourne Intermodal Hub', -37.81, 144.96, 'Oceania', 'Australia', 400000, 0.55, 0.25),
  dc('dc-hamburg', 'Hamburg Logistics Center', 53.52, 10.0, 'Western Europe', 'Germany', 500000, 0.6, 0.28),

  // ═══════════════════════════════════════════════════════════════════════════
  // FACTORIES / MANUFACTURING HUBS (24)
  // ═══════════════════════════════════════════════════════════════════════════
  factory('fac-foxconn-zhengzhou', 'Foxconn Zhengzhou (iPhone City)', 34.72, 113.65, 'East Asia', 'China', 500000, 0.85),
  factory('fac-foxconn-shenzhen', 'Foxconn Shenzhen Longhua', 22.68, 114.04, 'East Asia', 'China', 400000, 0.8),
  factory('fac-samsung-vietnam', 'Samsung Electronics Vietnam (Thai Nguyen)', 21.59, 105.84, 'Southeast Asia', 'Vietnam', 300000, 0.82),
  factory('fac-toyota-nagoya', 'Toyota Motor Tahara Plant', 34.65, 137.1, 'East Asia', 'Japan', 200000, 0.78),
  factory('fac-volkswagen-wolfsburg', 'Volkswagen Wolfsburg Plant', 52.42, 10.79, 'Western Europe', 'Germany', 250000, 0.72),
  factory('fac-tesla-shanghai', 'Tesla Gigafactory Shanghai', 30.87, 121.83, 'East Asia', 'China', 300000, 0.8),
  factory('fac-boeing-everett', 'Boeing Everett Factory', 47.92, -122.27, 'North America', 'United States', 50000, 0.7),
  factory('fac-airbus-toulouse', 'Airbus Final Assembly Line', 43.63, 1.37, 'Western Europe', 'France', 50000, 0.72),
  factory('fac-basf-ludwigshafen', 'BASF Ludwigshafen Chemical Complex', 49.49, 8.43, 'Western Europe', 'Germany', 400000, 0.75),
  factory('fac-posco-pohang', 'POSCO Pohang Steelworks', 36.02, 129.37, 'East Asia', 'South Korea', 600000, 0.78),
  factory('fac-tata-jamshedpur', 'Tata Steel Jamshedpur Works', 22.8, 86.2, 'South Asia', 'India', 300000, 0.72),
  mfg('mfg-detroit', 'Detroit Auto Manufacturing Corridor', 42.33, -83.05, 'North America', 'United States', 500000, 0.62),
  mfg('mfg-dongguan', 'Dongguan Manufacturing Zone', 23.04, 113.75, 'East Asia', 'China', 1000000, 0.78),
  mfg('mfg-suzhou', 'Suzhou Industrial Park', 31.31, 120.68, 'East Asia', 'China', 800000, 0.75),
  mfg('mfg-pune', 'Pune Industrial Cluster', 18.52, 73.86, 'South Asia', 'India', 400000, 0.7),
  mfg('mfg-monterrey', 'Monterrey Industrial Zone', 25.67, -100.31, 'North America', 'Mexico', 350000, 0.68),
  mfg('mfg-rayong', 'Rayong Eastern Seaboard Industrial', 12.68, 101.27, 'Southeast Asia', 'Thailand', 300000, 0.72),
  mfg('mfg-juarez', 'Ciudad Juarez Maquiladora Zone', 31.69, -106.42, 'North America', 'Mexico', 250000, 0.65),
  mfg('mfg-batam', 'Batam Industrial Park', 1.05, 104.03, 'Southeast Asia', 'Indonesia', 200000, 0.6),
  mfg('mfg-chennai', 'Chennai Automotive Corridor', 12.95, 80.14, 'South Asia', 'India', 350000, 0.68),
  mfg('mfg-istanbul', 'Istanbul Organized Industrial Zone', 41.05, 28.8, 'Southern Europe', 'Turkey', 250000, 0.62),
  mfg('mfg-hanoi', 'Hanoi Industrial Zones', 21.02, 105.83, 'Southeast Asia', 'Vietnam', 300000, 0.7),
  factory('fac-reliance-jamnagar', 'Reliance Jamnagar Refinery', 22.35, 70.0, 'South Asia', 'India', 700000, 0.82),
  factory('fac-sinopec-nanjing', 'Sinopec Nanjing Chemical', 32.2, 118.8, 'East Asia', 'China', 400000, 0.75),

  // ═══════════════════════════════════════════════════════════════════════════
  // GRANARIES / AGRICULTURAL TERMINALS (17)
  // ═══════════════════════════════════════════════════════════════════════════
  granary('gran-santos-br', 'Santos Grain Terminal', -23.97, -46.32, 'South America', 'Brazil', 3000000, 0.75),
  granary('gran-paranagua', 'Paranagua Grain Terminal', -25.52, -48.52, 'South America', 'Brazil', 2500000, 0.72),
  granary('gran-rosario', 'Rosario Grain Port Complex', -32.95, -60.65, 'South America', 'Argentina', 3500000, 0.7),
  granary('gran-buenosaires', 'Buenos Aires Grain Terminal', -34.58, -58.33, 'South America', 'Argentina', 1500000, 0.65),
  granary('gran-newOrleans', 'New Orleans Grain Elevator', 29.93, -90.06, 'North America', 'United States', 2500000, 0.68),
  granary('gran-duluth', 'Duluth-Superior Grain Terminal', 46.78, -92.11, 'North America', 'United States', 1500000, 0.55),
  granary('gran-vancouver', 'Vancouver Grain Terminal', 49.29, -123.07, 'North America', 'Canada', 2000000, 0.62),
  granary('gran-thunderbay', 'Thunder Bay Grain Terminal', 48.38, -89.25, 'North America', 'Canada', 1000000, 0.5),
  granary('gran-odesa', 'Odesa Grain Terminal', 46.49, 30.74, 'Eastern Europe', 'Ukraine', 2000000, 0.35),
  granary('gran-novorossiysk', 'Novorossiysk Grain Terminal', 44.72, 37.79, 'Eastern Europe', 'Russia', 2500000, 0.6),
  granary('gran-rouen', 'Rouen Grain Port', 49.44, 1.1, 'Western Europe', 'France', 1200000, 0.6),
  granary('gran-constanta', 'Constanta Grain Terminal', 44.18, 28.66, 'Eastern Europe', 'Romania', 800000, 0.55),
  granary('gran-mundra-in', 'Mundra Agri Terminal', 22.74, 69.7, 'South Asia', 'India', 800000, 0.65),
  granary('gran-durban-za', 'Durban Grain Terminal', -29.88, 31.05, 'Sub-Saharan Africa', 'South Africa', 600000, 0.6),
  granary('gran-geelong', 'Geelong Grain Terminal', -38.15, 144.36, 'Oceania', 'Australia', 1200000, 0.55),
  granary('gran-fremantle', 'Fremantle CBH Grain Terminal', -32.06, 115.74, 'Oceania', 'Australia', 900000, 0.5),
  granary('gran-beira', 'Beira Grain Terminal', -19.84, 34.87, 'Sub-Saharan Africa', 'Mozambique', 300000, 0.55),

  // ═══════════════════════════════════════════════════════════════════════════
  // WAREHOUSES (10)
  // ═══════════════════════════════════════════════════════════════════════════
  wh('wh-newjersey', 'New Jersey Warehouse Complex', 40.73, -74.17, 'North America', 'United States', 500000, 0.7),
  wh('wh-ontario-ca', 'Ontario (CA) Warehouse Hub', 34.06, -117.65, 'North America', 'United States', 600000, 0.72),
  wh('wh-tokyo-chiba', 'Chiba Warehouse District', 35.6, 140.1, 'East Asia', 'Japan', 300000, 0.65),
  wh('wh-shanghai-wd', 'Shanghai Waigaoqiao Bonded Warehouse', 31.36, 121.6, 'East Asia', 'China', 400000, 0.72),
  wh('wh-rotterdam-eur', 'Europoort Warehouse Complex', 51.93, 4.1, 'Western Europe', 'Netherlands', 350000, 0.62),
  wh('wh-dubai-jafza', 'JAFZA Warehouse Complex', 25.0, 55.08, 'Middle East', 'UAE', 400000, 0.58),
  wh('wh-singapore-jrl', 'Jurong Logistics Hub', 1.32, 103.7, 'Southeast Asia', 'Singapore', 300000, 0.68),
  wh('wh-saopaulo-gru', 'Guarulhos Cargo Warehouse', -23.42, -46.48, 'South America', 'Brazil', 200000, 0.6),
  wh('wh-nairobi', 'Nairobi Industrial Area Warehouse', -1.31, 36.85, 'East Africa', 'Kenya', 100000, 0.65),
  wh('wh-sydney', 'Western Sydney Logistics Park', -33.87, 150.89, 'Oceania', 'Australia', 250000, 0.55),

  // ═══════════════════════════════════════════════════════════════════════════
  // INLAND PORTS (6)
  // ═══════════════════════════════════════════════════════════════════════════
  inland('ip-kansas', 'Kansas City SmartPort', 39.1, -94.6, 'North America', 'United States', 300000, 0.55),
  inland('ip-madrid', 'Madrid Dry Port', 40.42, -3.7, 'Southern Europe', 'Spain', 200000, 0.5),
  inland('ip-nagpur', 'Nagpur MIHAN SEZ', 21.09, 79.05, 'South Asia', 'India', 150000, 0.45),
  inland('ip-duisburg', 'Duisburg Inland Port', 51.45, 6.76, 'Western Europe', 'Germany', 250000, 0.6),
  inland('ip-zhengzhou', 'Zhengzhou Inland Port', 34.75, 113.6, 'East Asia', 'China', 300000, 0.62),
  inland('ip-kampala', 'Kampala ICD', 0.32, 32.57, 'East Africa', 'Uganda', 80000, 0.55),

  // ═══════════════════════════════════════════════════════════════════════════
  // BORDER CROSSINGS (6)
  // ═══════════════════════════════════════════════════════════════════════════
  border('bx-laredo', 'Laredo Border Crossing', 27.51, -99.5, 'North America', 'United States', 400000, 0.7),
  border('bx-detroit-windsor', 'Detroit-Windsor Tunnel/Ambassador Bridge', 42.33, -83.04, 'North America', 'United States', 350000, 0.65),
  border('bx-khorgos', 'Khorgos Gateway', 44.23, 80.27, 'Central Asia', 'Kazakhstan', 200000, 0.55),
  border('bx-dover-calais', 'Dover-Calais Channel Crossing', 51.12, 1.31, 'Western Europe', 'United Kingdom', 300000, 0.62),
  border('bx-el-paso', 'El Paso Bridge of the Americas', 31.76, -106.45, 'North America', 'United States', 250000, 0.6),
  border('bx-wagah', 'Wagah Border', 31.6, 74.57, 'South Asia', 'Pakistan', 50000, 0.7),
];

// ─── EDGES (550+) ─────────────────────────────────────────────────────────────

const SEED_EDGES: GraphEdge[] = [
  // ═══════════════════════════════════════════════════════════════════════════
  // MAJOR MARITIME ROUTES
  // ═══════════════════════════════════════════════════════════════════════════

  // Asia Internal
  edge('sea-shanghai-singapore', 'port-shanghai', 'port-singapore', 'maritime', 3800, 120, 1500, 0.92, 0.3, 0.15, 50000),
  edge('sea-singapore-shanghai', 'port-singapore', 'port-shanghai', 'maritime', 3800, 120, 1500, 0.92, 0.3, 0.15, 50000),
  edge('sea-shanghai-busan', 'port-shanghai', 'port-busan', 'maritime', 900, 36, 600, 0.95, 0.2, 0.1, 60000),
  edge('sea-busan-shanghai', 'port-busan', 'port-shanghai', 'maritime', 900, 36, 600, 0.95, 0.2, 0.1, 60000),
  edge('sea-shanghai-hongkong', 'port-shanghai', 'port-hongkong', 'maritime', 1200, 48, 800, 0.94, 0.25, 0.1, 45000),
  edge('sea-hongkong-shanghai', 'port-hongkong', 'port-shanghai', 'maritime', 1200, 48, 800, 0.94, 0.25, 0.1, 45000),
  edge('sea-shenzhen-hongkong', 'port-shenzhen', 'port-hongkong', 'maritime', 50, 4, 100, 0.98, 0.15, 0.03, 30000),
  edge('sea-hongkong-shenzhen', 'port-hongkong', 'port-shenzhen', 'maritime', 50, 4, 100, 0.98, 0.15, 0.03, 30000),
  edge('sea-shenzhen-singapore', 'port-shenzhen', 'port-singapore', 'maritime', 3200, 108, 1400, 0.91, 0.3, 0.15, 40000),
  edge('sea-guangzhou-singapore', 'port-guangzhou', 'port-singapore', 'maritime', 3300, 110, 1350, 0.9, 0.32, 0.16, 35000),
  edge('sea-ningbo-busan', 'port-ningbo', 'port-busan', 'maritime', 1000, 40, 650, 0.94, 0.22, 0.1, 55000),
  edge('sea-busan-ningbo', 'port-busan', 'port-ningbo', 'maritime', 1000, 40, 650, 0.94, 0.22, 0.1, 55000),
  edge('sea-qingdao-busan', 'port-qingdao', 'port-busan', 'maritime', 700, 28, 500, 0.95, 0.18, 0.08, 45000),
  edge('sea-busan-tokyo', 'port-busan', 'port-tokyo', 'maritime', 900, 32, 550, 0.95, 0.2, 0.08, 35000),
  edge('sea-tokyo-busan', 'port-tokyo', 'port-busan', 'maritime', 900, 32, 550, 0.95, 0.2, 0.08, 35000),
  edge('sea-shanghai-tokyo', 'port-shanghai', 'port-tokyo', 'maritime', 1800, 60, 1000, 0.93, 0.25, 0.1, 40000),
  edge('sea-kaohsiung-hongkong', 'port-kaohsiung', 'port-hongkong', 'maritime', 700, 24, 450, 0.95, 0.2, 0.08, 35000),
  edge('sea-xiamen-singapore', 'port-xiamen', 'port-singapore', 'maritime', 3000, 100, 1300, 0.91, 0.28, 0.14, 38000),
  edge('sea-dalian-busan', 'port-dalian', 'port-busan', 'maritime', 900, 36, 580, 0.94, 0.2, 0.1, 40000),
  edge('sea-tianjin-busan', 'port-tianjin', 'port-busan', 'maritime', 1000, 40, 620, 0.93, 0.22, 0.1, 42000),

  // Southeast Asia
  edge('sea-singapore-portklang', 'port-singapore', 'port-portklang', 'maritime', 350, 12, 250, 0.96, 0.18, 0.05, 40000),
  edge('sea-portklang-singapore', 'port-portklang', 'port-singapore', 'maritime', 350, 12, 250, 0.96, 0.18, 0.05, 40000),
  edge('sea-singapore-tanjungpelepas', 'port-singapore', 'port-tanjungpelepas', 'maritime', 40, 3, 80, 0.98, 0.1, 0.02, 50000),
  edge('sea-singapore-jakarta', 'port-singapore', 'port-jakarta', 'maritime', 900, 36, 650, 0.9, 0.35, 0.18, 30000),
  edge('sea-singapore-laemchabang', 'port-singapore', 'port-laemchabang', 'maritime', 1500, 55, 900, 0.91, 0.3, 0.15, 35000),
  edge('sea-singapore-hochiminh', 'port-singapore', 'port-hochiminh', 'maritime', 1100, 42, 700, 0.9, 0.32, 0.16, 30000),
  edge('sea-singapore-manila', 'port-singapore', 'port-manila', 'maritime', 2400, 80, 1100, 0.88, 0.35, 0.2, 25000),
  edge('sea-hongkong-haiphong', 'port-hongkong', 'port-haiphong', 'maritime', 700, 28, 500, 0.9, 0.3, 0.15, 25000),
  edge('sea-hongkong-manila', 'port-hongkong', 'port-manila', 'maritime', 1200, 44, 750, 0.89, 0.32, 0.18, 28000),

  // Asia → Middle East
  edge('sea-singapore-dubai', 'port-singapore', 'port-dubai', 'maritime', 6200, 192, 2200, 0.9, 0.25, 0.2, 40000),
  edge('sea-dubai-singapore', 'port-dubai', 'port-singapore', 'maritime', 6200, 192, 2200, 0.9, 0.25, 0.2, 40000),
  edge('sea-singapore-colombo', 'port-singapore', 'port-colombo', 'maritime', 2900, 96, 1200, 0.91, 0.28, 0.15, 35000),
  edge('sea-colombo-singapore', 'port-colombo', 'port-singapore', 'maritime', 2900, 96, 1200, 0.91, 0.28, 0.15, 35000),
  edge('sea-colombo-dubai', 'port-colombo', 'port-dubai', 'maritime', 3200, 108, 1400, 0.89, 0.3, 0.18, 30000),
  edge('sea-singapore-mumbai', 'port-singapore', 'port-mumbai', 'maritime', 4000, 144, 1800, 0.85, 0.5, 0.25, 25000),
  edge('sea-mumbai-dubai', 'port-mumbai', 'port-dubai', 'maritime', 1800, 60, 900, 0.87, 0.4, 0.2, 28000),
  edge('sea-dubai-mumbai', 'port-dubai', 'port-mumbai', 'maritime', 1800, 60, 900, 0.87, 0.4, 0.2, 28000),
  edge('sea-mundra-dubai', 'port-mundra', 'port-dubai', 'maritime', 1500, 48, 750, 0.88, 0.35, 0.18, 25000),
  edge('sea-chennai-singapore', 'port-chennai', 'port-singapore', 'maritime', 3000, 100, 1300, 0.87, 0.35, 0.2, 20000),
  edge('sea-chittagong-singapore', 'port-chittagong', 'port-singapore', 'maritime', 3500, 120, 1500, 0.83, 0.45, 0.28, 18000),
  edge('sea-karachi-dubai', 'port-karachi', 'port-dubai', 'maritime', 1800, 60, 850, 0.84, 0.4, 0.25, 15000),

  // Middle East Internal
  edge('sea-dubai-salalah', 'port-dubai', 'port-salalah', 'maritime', 1100, 36, 600, 0.92, 0.2, 0.12, 30000),
  edge('sea-salalah-dubai', 'port-salalah', 'port-dubai', 'maritime', 1100, 36, 600, 0.92, 0.2, 0.12, 30000),
  edge('sea-dubai-jeddah', 'port-dubai', 'port-jeddah', 'maritime', 3500, 120, 1400, 0.88, 0.3, 0.2, 25000),
  edge('sea-jeddah-dubai', 'port-jeddah', 'port-dubai', 'maritime', 3500, 120, 1400, 0.88, 0.3, 0.2, 25000),
  edge('sea-dammam-dubai', 'port-dammam', 'port-dubai', 'maritime', 600, 20, 350, 0.93, 0.18, 0.08, 20000),
  edge('sea-hamad-dubai', 'port-hamad', 'port-dubai', 'maritime', 400, 14, 250, 0.95, 0.15, 0.06, 18000),

  // Middle East → Europe (Suez)
  edge('sea-dubai-rotterdam', 'port-dubai', 'port-rotterdam', 'maritime', 11000, 360, 3500, 0.88, 0.3, 0.22, 35000),
  edge('sea-rotterdam-dubai', 'port-rotterdam', 'port-dubai', 'maritime', 11000, 360, 3500, 0.88, 0.3, 0.22, 35000),
  edge('sea-jeddah-piraeus', 'port-jeddah', 'port-piraeus', 'maritime', 3200, 108, 1500, 0.89, 0.28, 0.18, 30000),
  edge('sea-jeddah-gioia-tauro', 'port-jeddah', 'port-gioia-tauro', 'maritime', 4200, 140, 1800, 0.88, 0.3, 0.2, 28000),
  edge('sea-dubai-hamburg', 'port-dubai', 'port-hamburg', 'maritime', 11500, 380, 3700, 0.87, 0.32, 0.23, 32000),

  // Asia → Europe (direct)
  edge('sea-shanghai-rotterdam', 'port-shanghai', 'port-rotterdam', 'maritime', 19500, 600, 4500, 0.85, 0.35, 0.25, 30000),
  edge('sea-rotterdam-shanghai', 'port-rotterdam', 'port-shanghai', 'maritime', 19500, 600, 4500, 0.85, 0.35, 0.25, 30000),
  edge('sea-shanghai-piraeus', 'port-shanghai', 'port-piraeus', 'maritime', 16000, 500, 4000, 0.86, 0.32, 0.22, 28000),
  edge('sea-ningbo-rotterdam', 'port-ningbo', 'port-rotterdam', 'maritime', 19200, 590, 4400, 0.85, 0.34, 0.25, 28000),
  edge('sea-shenzhen-rotterdam', 'port-shenzhen', 'port-rotterdam', 'maritime', 18000, 560, 4200, 0.85, 0.33, 0.24, 27000),

  // Europe Internal
  edge('sea-rotterdam-hamburg', 'port-rotterdam', 'port-hamburg', 'maritime', 600, 24, 400, 0.96, 0.15, 0.05, 30000),
  edge('sea-hamburg-rotterdam', 'port-hamburg', 'port-rotterdam', 'maritime', 600, 24, 400, 0.96, 0.15, 0.05, 30000),
  edge('sea-rotterdam-antwerp', 'port-rotterdam', 'port-antwerp', 'maritime', 100, 6, 120, 0.98, 0.1, 0.02, 40000),
  edge('sea-antwerp-rotterdam', 'port-antwerp', 'port-rotterdam', 'maritime', 100, 6, 120, 0.98, 0.1, 0.02, 40000),
  edge('sea-rotterdam-felixstowe', 'port-rotterdam', 'port-felixstowe', 'maritime', 300, 14, 250, 0.95, 0.15, 0.05, 25000),
  edge('sea-felixstowe-rotterdam', 'port-felixstowe', 'port-rotterdam', 'maritime', 300, 14, 250, 0.95, 0.15, 0.05, 25000),
  edge('sea-rotterdam-lehavre', 'port-rotterdam', 'port-lehavre', 'maritime', 450, 18, 300, 0.95, 0.15, 0.05, 25000),
  edge('sea-rotterdam-bremerhaven', 'port-rotterdam', 'port-bremerhaven', 'maritime', 400, 16, 280, 0.96, 0.12, 0.04, 28000),
  edge('sea-antwerp-lehavre', 'port-antwerp', 'port-lehavre', 'maritime', 400, 16, 280, 0.95, 0.14, 0.05, 22000),
  edge('sea-hamburg-gdansk', 'port-hamburg', 'port-gdansk', 'maritime', 800, 30, 450, 0.93, 0.18, 0.08, 20000),
  edge('sea-gdansk-hamburg', 'port-gdansk', 'port-hamburg', 'maritime', 800, 30, 450, 0.93, 0.18, 0.08, 20000),
  edge('sea-piraeus-genoa', 'port-piraeus', 'port-genoa', 'maritime', 1800, 60, 900, 0.92, 0.2, 0.1, 22000),
  edge('sea-genoa-piraeus', 'port-genoa', 'port-piraeus', 'maritime', 1800, 60, 900, 0.92, 0.2, 0.1, 22000),
  edge('sea-piraeus-gioia-tauro', 'port-piraeus', 'port-gioia-tauro', 'maritime', 800, 28, 400, 0.94, 0.15, 0.06, 25000),
  edge('sea-genoa-barcelona', 'port-genoa', 'port-barcelona', 'maritime', 800, 28, 420, 0.93, 0.18, 0.08, 20000),
  edge('sea-barcelona-valencia', 'port-barcelona', 'port-valencia', 'maritime', 350, 12, 200, 0.96, 0.12, 0.04, 18000),
  edge('sea-valencia-algeciras', 'port-valencia', 'port-algeciras', 'maritime', 650, 22, 350, 0.94, 0.15, 0.06, 20000),
  edge('sea-algeciras-tangier', 'port-algeciras', 'port-tangier', 'maritime', 30, 2, 60, 0.97, 0.1, 0.03, 35000),
  edge('sea-tangier-algeciras', 'port-tangier', 'port-algeciras', 'maritime', 30, 2, 60, 0.97, 0.1, 0.03, 35000),
  edge('sea-gothenburg-hamburg', 'port-gothenburg', 'port-hamburg', 'maritime', 700, 26, 380, 0.94, 0.15, 0.06, 15000),
  edge('sea-hamburg-stpetersburg', 'port-hamburg', 'port-stpetersburg', 'maritime', 2200, 72, 1200, 0.82, 0.35, 0.3, 12000),

  // Transpacific (Asia → North America)
  edge('sea-shanghai-losangeles', 'port-shanghai', 'port-losangeles', 'maritime', 10500, 336, 3400, 0.86, 0.45, 0.2, 40000),
  edge('sea-losangeles-shanghai', 'port-losangeles', 'port-shanghai', 'maritime', 10500, 336, 3400, 0.86, 0.45, 0.2, 40000),
  edge('sea-busan-losangeles', 'port-busan', 'port-losangeles', 'maritime', 9500, 312, 3200, 0.87, 0.4, 0.18, 45000),
  edge('sea-losangeles-busan', 'port-losangeles', 'port-busan', 'maritime', 9500, 312, 3200, 0.87, 0.4, 0.18, 45000),
  edge('sea-shanghai-longbeach', 'port-shanghai', 'port-longbeach', 'maritime', 10500, 336, 3350, 0.86, 0.42, 0.2, 38000),
  edge('sea-ningbo-losangeles', 'port-ningbo', 'port-losangeles', 'maritime', 10300, 330, 3300, 0.86, 0.43, 0.2, 35000),
  edge('sea-shenzhen-losangeles', 'port-shenzhen', 'port-losangeles', 'maritime', 11000, 350, 3500, 0.85, 0.44, 0.21, 36000),
  edge('sea-busan-seattle', 'port-busan', 'port-seattle', 'maritime', 8200, 280, 2900, 0.88, 0.35, 0.16, 35000),
  edge('sea-shanghai-vancouver', 'port-shanghai', 'port-vancouver', 'maritime', 9800, 320, 3100, 0.87, 0.4, 0.18, 32000),
  edge('sea-busan-vancouver', 'port-busan', 'port-vancouver', 'maritime', 8500, 288, 2950, 0.88, 0.36, 0.17, 30000),
  edge('sea-shanghai-oakland', 'port-shanghai', 'port-oakland', 'maritime', 10200, 330, 3300, 0.86, 0.42, 0.2, 28000),
  edge('sea-singapore-losangeles', 'port-singapore', 'port-losangeles', 'maritime', 14500, 450, 4000, 0.84, 0.4, 0.22, 30000),

  // Transatlantic (Europe → North America)
  edge('sea-rotterdam-newyork', 'port-rotterdam', 'port-newyork', 'maritime', 6000, 192, 2500, 0.9, 0.3, 0.15, 30000),
  edge('sea-newyork-rotterdam', 'port-newyork', 'port-rotterdam', 'maritime', 6000, 192, 2500, 0.9, 0.3, 0.15, 30000),
  edge('sea-hamburg-newyork', 'port-hamburg', 'port-newyork', 'maritime', 6400, 200, 2600, 0.89, 0.3, 0.16, 28000),
  edge('sea-antwerp-newyork', 'port-antwerp', 'port-newyork', 'maritime', 5800, 188, 2450, 0.9, 0.28, 0.15, 28000),
  edge('sea-lehavre-newyork', 'port-lehavre', 'port-newyork', 'maritime', 5500, 180, 2350, 0.9, 0.26, 0.14, 25000),
  edge('sea-felixstowe-newyork', 'port-felixstowe', 'port-newyork', 'maritime', 5400, 176, 2300, 0.89, 0.28, 0.15, 22000),
  edge('sea-rotterdam-savannah', 'port-rotterdam', 'port-savannah', 'maritime', 7200, 228, 2800, 0.89, 0.28, 0.16, 25000),
  edge('sea-rotterdam-houston', 'port-rotterdam', 'port-houston', 'maritime', 8500, 270, 3000, 0.88, 0.3, 0.18, 22000),
  edge('sea-antwerp-charleston', 'port-antwerp', 'port-charleston', 'maritime', 6500, 208, 2600, 0.89, 0.28, 0.15, 22000),
  edge('sea-rotterdam-montreal', 'port-rotterdam', 'port-montreal', 'maritime', 5800, 192, 2400, 0.88, 0.28, 0.16, 20000),

  // US Coast Internal
  edge('sea-losangeles-longbeach', 'port-losangeles', 'port-longbeach', 'maritime', 5, 1, 20, 0.99, 0.05, 0.01, 50000),
  edge('sea-newyork-savannah', 'port-newyork', 'port-savannah', 'maritime', 1200, 48, 800, 0.93, 0.2, 0.08, 25000),
  edge('sea-savannah-charleston', 'port-savannah', 'port-charleston', 'maritime', 200, 8, 150, 0.96, 0.1, 0.03, 20000),
  edge('sea-houston-newyork', 'port-houston', 'port-newyork', 'maritime', 3200, 108, 1500, 0.91, 0.25, 0.12, 22000),

  // Panama Canal routes
  edge('sea-colon-newyork', 'port-colon', 'port-newyork', 'maritime', 3200, 108, 1400, 0.9, 0.3, 0.15, 25000),
  edge('sea-newyork-colon', 'port-newyork', 'port-colon', 'maritime', 3200, 108, 1400, 0.9, 0.3, 0.15, 25000),
  edge('sea-shanghai-colon', 'port-shanghai', 'port-colon', 'maritime', 17000, 530, 4200, 0.84, 0.4, 0.25, 28000),
  edge('sea-busan-colon', 'port-busan', 'port-colon', 'maritime', 15000, 470, 3800, 0.85, 0.38, 0.22, 26000),
  edge('sea-colon-cartagena', 'port-colon', 'port-cartagena', 'maritime', 600, 20, 350, 0.93, 0.18, 0.08, 22000),
  edge('sea-cartagena-houston', 'port-cartagena', 'port-houston', 'maritime', 2800, 96, 1300, 0.9, 0.28, 0.14, 20000),
  edge('sea-manzanillo-losangeles', 'port-manzanillo-mx', 'port-losangeles', 'maritime', 2400, 80, 1200, 0.9, 0.3, 0.15, 20000),

  // South America
  edge('sea-rotterdam-santos', 'port-rotterdam', 'port-santos', 'maritime', 9600, 312, 3100, 0.84, 0.3, 0.2, 20000),
  edge('sea-santos-rotterdam', 'port-santos', 'port-rotterdam', 'maritime', 9600, 312, 3100, 0.84, 0.3, 0.2, 20000),
  edge('sea-santos-buenosaires', 'port-santos', 'port-buenosaires', 'maritime', 2000, 72, 1000, 0.88, 0.25, 0.12, 18000),
  edge('sea-buenosaires-santos', 'port-buenosaires', 'port-santos', 'maritime', 2000, 72, 1000, 0.88, 0.25, 0.12, 18000),
  edge('sea-santos-cartagena', 'port-santos', 'port-cartagena', 'maritime', 5000, 168, 2000, 0.86, 0.3, 0.18, 16000),
  edge('sea-callao-colon', 'port-callao', 'port-colon', 'maritime', 2800, 96, 1300, 0.88, 0.25, 0.15, 15000),
  edge('sea-sanantonio-callao', 'port-sanantonio', 'port-callao', 'maritime', 3000, 100, 1400, 0.87, 0.22, 0.14, 14000),
  edge('sea-guayaquil-colon', 'port-guayaquil', 'port-colon', 'maritime', 1200, 42, 700, 0.9, 0.2, 0.1, 12000),
  edge('sea-shanghai-santos', 'port-shanghai', 'port-santos', 'maritime', 22000, 680, 5000, 0.82, 0.4, 0.28, 22000),

  // Africa
  edge('sea-dubai-durban', 'port-dubai', 'port-durban', 'maritime', 6800, 216, 2500, 0.83, 0.25, 0.22, 18000),
  edge('sea-durban-dubai', 'port-durban', 'port-dubai', 'maritime', 6800, 216, 2500, 0.83, 0.25, 0.22, 18000),
  edge('sea-dubai-mombasa', 'port-dubai', 'port-mombasa', 'maritime', 4500, 144, 1800, 0.85, 0.3, 0.2, 15000),
  edge('sea-mombasa-dubai', 'port-mombasa', 'port-dubai', 'maritime', 4500, 144, 1800, 0.85, 0.3, 0.2, 15000),
  edge('sea-shanghai-durban', 'port-shanghai', 'port-durban', 'maritime', 14000, 440, 3800, 0.83, 0.35, 0.25, 20000),
  edge('sea-durban-capetown', 'port-durban', 'port-capetown', 'maritime', 1700, 56, 800, 0.9, 0.2, 0.1, 12000),
  edge('sea-capetown-durban', 'port-capetown', 'port-durban', 'maritime', 1700, 56, 800, 0.9, 0.2, 0.1, 12000),
  edge('sea-tangier-rotterdam', 'port-tangier', 'port-rotterdam', 'maritime', 2800, 92, 1200, 0.91, 0.22, 0.1, 28000),
  edge('sea-rotterdam-tangier', 'port-rotterdam', 'port-tangier', 'maritime', 2800, 92, 1200, 0.91, 0.22, 0.1, 28000),
  edge('sea-tangier-newyork', 'port-tangier', 'port-newyork', 'maritime', 5800, 188, 2400, 0.88, 0.28, 0.15, 22000),
  edge('sea-singapore-djibouti', 'port-singapore', 'port-djibouti', 'maritime', 6500, 200, 2400, 0.86, 0.28, 0.2, 20000),
  edge('sea-djibouti-jeddah', 'port-djibouti', 'port-jeddah', 'maritime', 1200, 40, 600, 0.88, 0.25, 0.18, 18000),
  edge('sea-mombasa-daressalaam', 'port-mombasa', 'port-daressalaam', 'maritime', 700, 24, 400, 0.88, 0.3, 0.15, 10000),
  edge('sea-lagos-abidjan', 'port-lagos', 'port-abidjan', 'maritime', 1200, 42, 700, 0.82, 0.4, 0.28, 8000),
  edge('sea-abidjan-tema', 'port-abidjan', 'port-tema', 'maritime', 550, 20, 350, 0.85, 0.35, 0.2, 8000),
  edge('sea-tangier-lagos', 'port-tangier', 'port-lagos', 'maritime', 4200, 140, 1800, 0.82, 0.4, 0.3, 10000),
  edge('sea-rotterdam-lagos', 'port-rotterdam', 'port-lagos', 'maritime', 6500, 210, 2600, 0.82, 0.4, 0.3, 12000),

  // Oceania
  edge('sea-shanghai-melbourne', 'port-shanghai', 'port-melbourne', 'maritime', 9200, 300, 3000, 0.87, 0.3, 0.16, 22000),
  edge('sea-melbourne-shanghai', 'port-melbourne', 'port-shanghai', 'maritime', 9200, 300, 3000, 0.87, 0.3, 0.16, 22000),
  edge('sea-singapore-melbourne', 'port-singapore', 'port-melbourne', 'maritime', 6200, 200, 2300, 0.89, 0.25, 0.14, 20000),
  edge('sea-melbourne-sydney', 'port-melbourne', 'port-sydney', 'maritime', 900, 32, 450, 0.95, 0.15, 0.05, 15000),
  edge('sea-sydney-melbourne', 'port-sydney', 'port-melbourne', 'maritime', 900, 32, 450, 0.95, 0.15, 0.05, 15000),
  edge('sea-sydney-brisbane', 'port-sydney', 'port-brisbane', 'maritime', 1000, 36, 500, 0.94, 0.15, 0.06, 12000),
  edge('sea-melbourne-tauranga', 'port-melbourne', 'port-tauranga', 'maritime', 2700, 90, 1200, 0.9, 0.18, 0.1, 10000),
  edge('sea-busan-sydney', 'port-busan', 'port-sydney', 'maritime', 8500, 280, 2800, 0.87, 0.28, 0.15, 18000),

  // ═══════════════════════════════════════════════════════════════════════════
  // AIR CARGO ROUTES
  // ═══════════════════════════════════════════════════════════════════════════

  // Transpacific Air
  edge('air-hongkong-memphis', 'air-hongkong', 'air-memphis', 'air', 13000, 16, 8500, 0.94, 0.3, 0.08, 5000),
  edge('air-memphis-hongkong', 'air-memphis', 'air-hongkong', 'air', 13000, 16, 8500, 0.94, 0.3, 0.08, 5000),
  edge('air-hongkong-losangeles', 'air-hongkong', 'air-losangeles', 'air', 11600, 14, 7500, 0.93, 0.32, 0.09, 4500),
  edge('air-shanghai-losangeles', 'air-shanghai-pu', 'air-losangeles', 'air', 10400, 13, 7000, 0.92, 0.35, 0.1, 4000),
  edge('air-incheon-losangeles', 'air-incheon', 'air-losangeles', 'air', 9500, 12, 6500, 0.93, 0.3, 0.08, 4000),
  edge('air-incheon-anchorage', 'air-incheon', 'air-anchorage', 'air', 5600, 7, 4500, 0.95, 0.2, 0.06, 3500),
  edge('air-anchorage-louisville', 'air-anchorage', 'air-louisville', 'air', 5200, 7, 4200, 0.95, 0.18, 0.05, 3500),
  edge('air-anchorage-memphis', 'air-anchorage', 'air-memphis', 'air', 5800, 8, 4600, 0.94, 0.2, 0.06, 4000),
  edge('air-tokyo-anchorage', 'air-tokyo-narita', 'air-anchorage', 'air', 5600, 7, 4500, 0.95, 0.2, 0.06, 3000),
  edge('air-taipei-losangeles', 'air-taipei', 'air-losangeles', 'air', 10800, 13, 7200, 0.92, 0.32, 0.09, 3500),
  edge('air-guangzhou-losangeles', 'air-guangzhou', 'air-losangeles', 'air', 11200, 14, 7400, 0.92, 0.34, 0.1, 3000),
  edge('air-shanghai-chicago', 'air-shanghai-pu', 'air-chicago', 'air', 11100, 14, 7300, 0.92, 0.33, 0.09, 3500),

  // Asia → Europe Air
  edge('air-hongkong-frankfurt', 'air-hongkong', 'air-frankfurt', 'air', 9200, 12, 6500, 0.93, 0.25, 0.07, 4000),
  edge('air-frankfurt-hongkong', 'air-frankfurt', 'air-hongkong', 'air', 9200, 12, 6500, 0.93, 0.25, 0.07, 4000),
  edge('air-hongkong-london', 'air-hongkong', 'air-london', 'air', 9600, 12, 6800, 0.93, 0.28, 0.07, 3500),
  edge('air-shanghai-amsterdam', 'air-shanghai-pu', 'air-amsterdam', 'air', 8800, 11, 6200, 0.93, 0.26, 0.07, 3500),
  edge('air-shanghai-frankfurt', 'air-shanghai-pu', 'air-frankfurt', 'air', 9000, 11, 6300, 0.93, 0.26, 0.07, 3500),
  edge('air-incheon-frankfurt', 'air-incheon', 'air-frankfurt', 'air', 8600, 11, 6000, 0.93, 0.24, 0.07, 3000),
  edge('air-tokyo-amsterdam', 'air-tokyo-narita', 'air-amsterdam', 'air', 9300, 12, 6500, 0.93, 0.25, 0.07, 3000),
  edge('air-singapore-london', 'air-singapore', 'air-london', 'air', 10800, 13, 7000, 0.92, 0.28, 0.08, 3000),
  edge('air-singapore-amsterdam', 'air-singapore', 'air-amsterdam', 'air', 10200, 12, 6600, 0.92, 0.26, 0.08, 3000),
  edge('air-bangkok-frankfurt', 'air-bangkok', 'air-frankfurt', 'air', 8800, 11, 6100, 0.92, 0.28, 0.08, 2500),

  // Middle East Hub Air
  edge('air-dubai-frankfurt', 'air-dubai', 'air-frankfurt', 'air', 4800, 7, 4200, 0.95, 0.2, 0.05, 3500),
  edge('air-frankfurt-dubai', 'air-frankfurt', 'air-dubai', 'air', 4800, 7, 4200, 0.95, 0.2, 0.05, 3500),
  edge('air-dubai-london', 'air-dubai-intl', 'air-london', 'air', 5500, 8, 4600, 0.94, 0.22, 0.06, 3500),
  edge('air-london-dubai', 'air-london', 'air-dubai-intl', 'air', 5500, 8, 4600, 0.94, 0.22, 0.06, 3500),
  edge('air-doha-london', 'air-doha', 'air-london', 'air', 5200, 7, 4400, 0.95, 0.2, 0.05, 3000),
  edge('air-doha-paris', 'air-doha', 'air-paris', 'air', 5000, 7, 4300, 0.95, 0.2, 0.05, 3000),
  edge('air-dubai-hongkong', 'air-dubai', 'air-hongkong', 'air', 5900, 8, 4800, 0.94, 0.22, 0.06, 3500),
  edge('air-hongkong-dubai', 'air-hongkong', 'air-dubai', 'air', 5900, 8, 4800, 0.94, 0.22, 0.06, 3500),
  edge('air-dubai-mumbai', 'air-dubai', 'air-mumbai', 'air', 2000, 3, 2200, 0.95, 0.3, 0.08, 3000),
  edge('air-mumbai-dubai', 'air-mumbai', 'air-dubai', 'air', 2000, 3, 2200, 0.95, 0.3, 0.08, 3000),
  edge('air-dubai-singapore', 'air-dubai', 'air-singapore', 'air', 5800, 8, 4700, 0.94, 0.22, 0.06, 3000),
  edge('air-istanbul-dubai', 'air-istanbul', 'air-dubai-intl', 'air', 3100, 5, 3000, 0.94, 0.2, 0.06, 2500),

  // Transatlantic Air
  edge('air-frankfurt-memphis', 'air-frankfurt', 'air-memphis', 'air', 8000, 11, 5800, 0.93, 0.2, 0.06, 3000),
  edge('air-memphis-frankfurt', 'air-memphis', 'air-frankfurt', 'air', 8000, 11, 5800, 0.93, 0.2, 0.06, 3000),
  edge('air-london-memphis', 'air-london', 'air-memphis', 'air', 7200, 10, 5400, 0.93, 0.22, 0.06, 2800),
  edge('air-london-chicago', 'air-london', 'air-chicago', 'air', 6300, 9, 4800, 0.93, 0.2, 0.06, 2500),
  edge('air-frankfurt-chicago', 'air-frankfurt', 'air-chicago', 'air', 7100, 10, 5200, 0.93, 0.2, 0.06, 2500),
  edge('air-amsterdam-chicago', 'air-amsterdam', 'air-chicago', 'air', 6800, 9, 5000, 0.93, 0.2, 0.06, 2500),
  edge('air-paris-miami', 'air-paris', 'air-miami', 'air', 7500, 10, 5500, 0.93, 0.2, 0.06, 2500),
  edge('air-miami-saopaulo', 'air-miami', 'air-saopaulo', 'air', 6800, 9, 5000, 0.91, 0.25, 0.1, 2000),
  edge('air-saopaulo-miami', 'air-saopaulo', 'air-miami', 'air', 6800, 9, 5000, 0.91, 0.25, 0.1, 2000),

  // Europe Internal Air
  edge('air-amsterdam-london', 'air-amsterdam', 'air-london', 'air', 370, 1.5, 500, 0.97, 0.15, 0.02, 2500),
  edge('air-london-amsterdam', 'air-london', 'air-amsterdam', 'air', 370, 1.5, 500, 0.97, 0.15, 0.02, 2500),
  edge('air-frankfurt-amsterdam', 'air-frankfurt', 'air-amsterdam', 'air', 370, 1.5, 480, 0.97, 0.12, 0.02, 2500),
  edge('air-amsterdam-frankfurt', 'air-amsterdam', 'air-frankfurt', 'air', 370, 1.5, 480, 0.97, 0.12, 0.02, 2500),
  edge('air-london-paris', 'air-london', 'air-paris', 'air', 340, 1.5, 450, 0.97, 0.15, 0.02, 2000),
  edge('air-paris-frankfurt', 'air-paris', 'air-frankfurt', 'air', 450, 1.5, 500, 0.97, 0.12, 0.02, 2000),
  edge('air-istanbul-frankfurt', 'air-istanbul', 'air-frankfurt', 'air', 2000, 3, 2200, 0.95, 0.18, 0.05, 2500),
  edge('air-istanbul-london', 'air-istanbul', 'air-london', 'air', 2500, 4, 2600, 0.94, 0.2, 0.06, 2000),

  // US Internal Air
  edge('air-memphis-louisville', 'air-memphis', 'air-louisville', 'air', 500, 1.5, 600, 0.97, 0.15, 0.02, 5000),
  edge('air-louisville-memphis', 'air-louisville', 'air-memphis', 'air', 500, 1.5, 600, 0.97, 0.15, 0.02, 5000),
  edge('air-memphis-miami', 'air-memphis', 'air-miami', 'air', 1500, 3, 1500, 0.95, 0.18, 0.04, 3000),
  edge('air-memphis-chicago', 'air-memphis', 'air-chicago', 'air', 800, 2, 900, 0.96, 0.15, 0.03, 3500),
  edge('air-losangeles-memphis', 'air-losangeles', 'air-memphis', 'air', 2600, 4, 2200, 0.95, 0.2, 0.04, 3000),
  edge('air-losangeles-chicago', 'air-losangeles', 'air-chicago', 'air', 2800, 4.5, 2400, 0.95, 0.2, 0.04, 2500),
  edge('air-chicago-miami', 'air-chicago', 'air-miami', 'air', 1900, 3, 1800, 0.95, 0.18, 0.04, 2500),

  // India Air
  edge('air-delhi-london', 'air-delhi', 'air-london', 'air', 6700, 9, 5000, 0.92, 0.28, 0.08, 2000),
  edge('air-mumbai-london', 'air-mumbai', 'air-london', 'air', 7200, 9.5, 5200, 0.92, 0.3, 0.08, 2000),
  edge('air-delhi-frankfurt', 'air-delhi', 'air-frankfurt', 'air', 6100, 8, 4600, 0.93, 0.26, 0.07, 2000),
  edge('air-bangalore-singapore', 'air-bangalore', 'air-singapore', 'air', 3000, 4, 2800, 0.93, 0.22, 0.06, 1500),
  edge('air-delhi-hongkong', 'air-delhi', 'air-hongkong', 'air', 3800, 5, 3200, 0.93, 0.25, 0.07, 1500),

  // Africa Air
  edge('air-johannesburg-dubai', 'air-johannesburg', 'air-dubai-intl', 'air', 6500, 9, 4800, 0.91, 0.25, 0.1, 1500),
  edge('air-dubai-johannesburg', 'air-dubai-intl', 'air-johannesburg', 'air', 6500, 9, 4800, 0.91, 0.25, 0.1, 1500),
  edge('air-nairobi-dubai', 'air-nairobi', 'air-dubai-intl', 'air', 4200, 6, 3500, 0.92, 0.22, 0.08, 1200),
  edge('air-addisababa-dubai', 'air-addisababa', 'air-dubai-intl', 'air', 3200, 5, 2800, 0.91, 0.25, 0.1, 1500),
  edge('air-addisababa-london', 'air-addisababa', 'air-london', 'air', 6000, 8, 4500, 0.9, 0.28, 0.12, 1200),
  edge('air-nairobi-amsterdam', 'air-nairobi', 'air-amsterdam', 'air', 6800, 9, 5000, 0.91, 0.26, 0.1, 1000),
  edge('air-johannesburg-london', 'air-johannesburg', 'air-london', 'air', 9000, 11, 6000, 0.91, 0.28, 0.1, 1200),

  // Oceania Air
  edge('air-sydney-hongkong', 'air-sydney', 'air-hongkong', 'air', 7400, 10, 5200, 0.93, 0.25, 0.07, 2000),
  edge('air-hongkong-sydney', 'air-hongkong', 'air-sydney', 'air', 7400, 10, 5200, 0.93, 0.25, 0.07, 2000),
  edge('air-sydney-singapore', 'air-sydney', 'air-singapore', 'air', 6300, 8, 4600, 0.93, 0.22, 0.06, 2000),
  edge('air-sydney-losangeles', 'air-sydney', 'air-losangeles', 'air', 12000, 15, 8000, 0.91, 0.3, 0.1, 1500),

  // ═══════════════════════════════════════════════════════════════════════════
  // RAIL ROUTES
  // ═══════════════════════════════════════════════════════════════════════════

  // China-Europe Railway Express (Belt & Road)
  edge('rail-zhengzhou-duisburg', 'rail-zhengzhou', 'rail-duisburg', 'rail', 10200, 360, 4000, 0.82, 0.3, 0.25, 8000),
  edge('rail-duisburg-zhengzhou', 'rail-duisburg', 'rail-zhengzhou', 'rail', 10200, 360, 4000, 0.82, 0.3, 0.25, 8000),
  edge('rail-chengdu-duisburg', 'rail-chengdu', 'rail-duisburg', 'rail', 11000, 380, 4200, 0.8, 0.32, 0.27, 6000),
  edge('rail-xian-duisburg', 'rail-xian', 'rail-duisburg', 'rail', 9800, 340, 3800, 0.82, 0.28, 0.25, 7000),
  edge('rail-chengdu-lodz', 'rail-chengdu', 'rail-lodz', 'rail', 9800, 340, 3700, 0.81, 0.3, 0.26, 5000),
  edge('rail-zhengzhou-moscow', 'rail-zhengzhou', 'rail-moscow', 'rail', 7500, 264, 3200, 0.78, 0.35, 0.3, 6000),
  edge('rail-zhengzhou-hamburg', 'rail-zhengzhou', 'rail-hamburg', 'rail', 10500, 370, 4100, 0.81, 0.3, 0.26, 7000),
  edge('rail-xian-istanbul', 'rail-xian', 'rail-istanbul', 'rail', 8500, 300, 3500, 0.78, 0.32, 0.3, 4000),

  // Europe Internal Rail
  edge('rail-duisburg-hamburg', 'rail-duisburg', 'rail-hamburg', 'rail', 400, 8, 250, 0.95, 0.15, 0.04, 12000),
  edge('rail-hamburg-duisburg', 'rail-hamburg', 'rail-duisburg', 'rail', 400, 8, 250, 0.95, 0.15, 0.04, 12000),
  edge('rail-duisburg-lodz', 'rail-duisburg', 'rail-lodz', 'rail', 1100, 18, 500, 0.92, 0.2, 0.08, 8000),
  edge('rail-lodz-duisburg', 'rail-lodz', 'rail-duisburg', 'rail', 1100, 18, 500, 0.92, 0.2, 0.08, 8000),
  edge('rail-lodz-moscow', 'rail-lodz', 'rail-moscow', 'rail', 1500, 24, 700, 0.85, 0.3, 0.2, 5000),
  edge('rail-hamburg-madrid', 'rail-hamburg', 'rail-madrid', 'rail', 2200, 36, 1000, 0.9, 0.2, 0.1, 6000),
  edge('rail-madrid-hamburg', 'rail-madrid', 'rail-hamburg', 'rail', 2200, 36, 1000, 0.9, 0.2, 0.1, 6000),
  edge('rail-istanbul-lodz', 'rail-istanbul', 'rail-lodz', 'rail', 2000, 36, 900, 0.85, 0.25, 0.15, 4000),

  // Trans-Siberian
  edge('rail-moscow-novosibirsk', 'rail-moscow', 'rail-transib-novosibirsk', 'rail', 3300, 60, 1500, 0.8, 0.3, 0.25, 5000),
  edge('rail-novosibirsk-moscow', 'rail-transib-novosibirsk', 'rail-moscow', 'rail', 3300, 60, 1500, 0.8, 0.3, 0.25, 5000),

  // US Rail
  edge('rail-chicago-kansascity', 'rail-chicago', 'rail-kansascity', 'rail', 700, 14, 400, 0.93, 0.2, 0.06, 15000),
  edge('rail-kansascity-chicago', 'rail-kansascity', 'rail-chicago', 'rail', 700, 14, 400, 0.93, 0.2, 0.06, 15000),
  edge('rail-chicago-dallas', 'rail-chicago', 'rail-dallas', 'rail', 1500, 24, 700, 0.91, 0.22, 0.08, 12000),
  edge('rail-dallas-chicago', 'rail-dallas', 'rail-chicago', 'rail', 1500, 24, 700, 0.91, 0.22, 0.08, 12000),

  // India Rail
  edge('rail-mumbai-delhi', 'rail-mumbai-ct', 'rail-delhi-ct', 'rail', 1400, 24, 600, 0.85, 0.45, 0.2, 8000),
  edge('rail-delhi-mumbai', 'rail-delhi-ct', 'rail-mumbai-ct', 'rail', 1400, 24, 600, 0.85, 0.45, 0.2, 8000),

  // Kenya SGR
  edge('rail-mombasa-nairobi', 'rail-mombasa', 'rail-nairobi', 'rail', 480, 8, 300, 0.88, 0.3, 0.15, 5000),
  edge('rail-nairobi-mombasa', 'rail-nairobi', 'rail-mombasa', 'rail', 480, 8, 300, 0.88, 0.3, 0.15, 5000),

  // China Internal Rail
  edge('rail-zhengzhou-chengdu', 'rail-zhengzhou', 'rail-chengdu', 'rail', 1100, 16, 400, 0.93, 0.22, 0.08, 15000),
  edge('rail-chengdu-zhengzhou', 'rail-chengdu', 'rail-zhengzhou', 'rail', 1100, 16, 400, 0.93, 0.22, 0.08, 15000),
  edge('rail-zhengzhou-xian', 'rail-zhengzhou', 'rail-xian', 'rail', 500, 8, 200, 0.95, 0.18, 0.06, 18000),
  edge('rail-xian-zhengzhou', 'rail-xian', 'rail-zhengzhou', 'rail', 500, 8, 200, 0.95, 0.18, 0.06, 18000),

  // ═══════════════════════════════════════════════════════════════════════════
  // ROAD / INTERMODAL CONNECTIONS
  // ═══════════════════════════════════════════════════════════════════════════

  // Port ↔ DC / Airport / Rail
  edge('road-losangeles-dc', 'port-losangeles', 'dc-losangeles', 'road', 100, 3, 150, 0.95, 0.35, 0.05, 20000),
  edge('road-dc-losangeles', 'dc-losangeles', 'port-losangeles', 'road', 100, 3, 150, 0.95, 0.35, 0.05, 20000),
  edge('road-losangeles-chicago', 'port-losangeles', 'dc-chicago', 'road', 2800, 36, 1800, 0.9, 0.35, 0.12, 10000),
  edge('road-chicago-losangeles', 'dc-chicago', 'port-losangeles', 'road', 2800, 36, 1800, 0.9, 0.35, 0.12, 10000),
  edge('road-shanghai-shenzhen', 'port-shanghai', 'dc-shenzhen', 'road', 1200, 18, 800, 0.88, 0.5, 0.15, 15000),
  edge('road-shanghai-dc', 'port-shanghai', 'dc-shanghai', 'road', 30, 1, 50, 0.98, 0.15, 0.02, 25000),
  edge('road-dc-shanghai-port', 'dc-shanghai', 'port-shanghai', 'road', 30, 1, 50, 0.98, 0.15, 0.02, 25000),
  edge('road-rotterdam-amsterdam', 'port-rotterdam', 'dc-amsterdam', 'road', 80, 1.5, 80, 0.97, 0.15, 0.02, 20000),
  edge('road-amsterdam-rotterdam', 'dc-amsterdam', 'port-rotterdam', 'road', 80, 1.5, 80, 0.97, 0.15, 0.02, 20000),
  edge('road-rotterdam-frankfurt', 'port-rotterdam', 'air-frankfurt', 'road', 450, 6, 350, 0.95, 0.2, 0.05, 8000),
  edge('road-hongkong-shenzhen', 'air-hongkong', 'dc-shenzhen', 'road', 50, 2, 150, 0.97, 0.4, 0.03, 20000),
  edge('road-shenzhen-hongkong', 'dc-shenzhen', 'air-hongkong', 'road', 50, 2, 150, 0.97, 0.4, 0.03, 20000),
  edge('road-dubai-port-dc', 'port-dubai', 'dc-dubai', 'road', 30, 1, 60, 0.98, 0.15, 0.02, 20000),
  edge('road-dc-dubai-port', 'dc-dubai', 'port-dubai', 'road', 30, 1, 60, 0.98, 0.15, 0.02, 20000),
  edge('road-dubai-port-air', 'port-dubai', 'air-dubai', 'road', 40, 1, 70, 0.97, 0.18, 0.03, 15000),
  edge('road-newyork-dc', 'port-newyork', 'wh-newjersey', 'road', 20, 1, 40, 0.97, 0.3, 0.03, 15000),
  edge('road-dc-newyork', 'wh-newjersey', 'port-newyork', 'road', 20, 1, 40, 0.97, 0.3, 0.03, 15000),
  edge('road-savannah-atlanta', 'port-savannah', 'dc-atlanta', 'road', 400, 5, 300, 0.93, 0.25, 0.06, 12000),
  edge('road-atlanta-savannah', 'dc-atlanta', 'port-savannah', 'road', 400, 5, 300, 0.93, 0.25, 0.06, 12000),
  edge('road-mumbai-dc', 'port-mumbai', 'dc-mumbai', 'road', 30, 2, 80, 0.9, 0.6, 0.1, 10000),
  edge('road-dc-mumbai-port', 'dc-mumbai', 'port-mumbai', 'road', 30, 2, 80, 0.9, 0.6, 0.1, 10000),
  edge('road-singapore-dc', 'port-singapore', 'dc-singapore', 'road', 20, 0.5, 30, 0.98, 0.15, 0.02, 20000),
  edge('road-dc-singapore-port', 'dc-singapore', 'port-singapore', 'road', 20, 0.5, 30, 0.98, 0.15, 0.02, 20000),
  edge('road-hamburg-dc', 'port-hamburg', 'dc-hamburg', 'road', 15, 0.5, 25, 0.98, 0.12, 0.02, 15000),
  edge('road-dc-hamburg-port', 'dc-hamburg', 'port-hamburg', 'road', 15, 0.5, 25, 0.98, 0.12, 0.02, 15000),
  edge('road-laemchabang-bangkok', 'port-laemchabang', 'dc-bangkok', 'road', 120, 3, 120, 0.92, 0.4, 0.08, 10000),
  edge('road-bangkok-laemchabang', 'dc-bangkok', 'port-laemchabang', 'road', 120, 3, 120, 0.92, 0.4, 0.08, 10000),
  edge('road-melbourne-dc', 'port-melbourne', 'dc-melbourne', 'road', 15, 0.5, 25, 0.97, 0.15, 0.02, 12000),
  edge('road-dc-melbourne-port', 'dc-melbourne', 'port-melbourne', 'road', 15, 0.5, 25, 0.97, 0.15, 0.02, 12000),
  edge('road-santos-saopaulo', 'port-santos', 'dc-saopaulo', 'road', 70, 2, 100, 0.9, 0.45, 0.1, 10000),
  edge('road-saopaulo-santos', 'dc-saopaulo', 'port-santos', 'road', 70, 2, 100, 0.9, 0.45, 0.1, 10000),
  edge('road-durban-johannesburg', 'port-durban', 'dc-johannesburg', 'road', 570, 8, 400, 0.88, 0.3, 0.12, 8000),
  edge('road-johannesburg-durban', 'dc-johannesburg', 'port-durban', 'road', 570, 8, 400, 0.88, 0.3, 0.12, 8000),
  edge('road-london-felixstowe', 'dc-london', 'port-felixstowe', 'road', 130, 2.5, 120, 0.94, 0.25, 0.05, 10000),
  edge('road-felixstowe-london', 'port-felixstowe', 'dc-london', 'road', 130, 2.5, 120, 0.94, 0.25, 0.05, 10000),
  edge('road-colon-panama', 'port-colon', 'dc-panama', 'road', 80, 2, 100, 0.92, 0.3, 0.08, 8000),
  edge('road-panama-colon', 'dc-panama', 'port-colon', 'road', 80, 2, 100, 0.92, 0.3, 0.08, 8000),

  // Rail ↔ Port connections
  edge('road-port-shanghai-rail-zhengzhou', 'port-shanghai', 'rail-zhengzhou', 'road', 700, 10, 500, 0.9, 0.35, 0.1, 12000),
  edge('road-rail-zhengzhou-port-shanghai', 'rail-zhengzhou', 'port-shanghai', 'road', 700, 10, 500, 0.9, 0.35, 0.1, 12000),
  edge('road-port-hamburg-rail-hamburg', 'port-hamburg', 'rail-hamburg', 'road', 5, 0.5, 15, 0.99, 0.05, 0.01, 20000),
  edge('road-rail-hamburg-port-hamburg', 'rail-hamburg', 'port-hamburg', 'road', 5, 0.5, 15, 0.99, 0.05, 0.01, 20000),
  edge('road-port-rotterdam-rail-duisburg', 'port-rotterdam', 'rail-duisburg', 'road', 220, 4, 180, 0.95, 0.18, 0.04, 10000),
  edge('road-rail-duisburg-port-rotterdam', 'rail-duisburg', 'port-rotterdam', 'road', 220, 4, 180, 0.95, 0.18, 0.04, 10000),
  edge('road-rail-chicago-dc', 'rail-chicago', 'dc-chicago', 'road', 10, 0.5, 20, 0.98, 0.1, 0.01, 18000),
  edge('road-dc-chicago-rail', 'dc-chicago', 'rail-chicago', 'road', 10, 0.5, 20, 0.98, 0.1, 0.01, 18000),
  edge('road-mumbai-rail', 'port-mumbai', 'rail-mumbai-ct', 'road', 10, 1, 30, 0.95, 0.45, 0.05, 8000),
  edge('road-rail-mumbai-port', 'rail-mumbai-ct', 'port-mumbai', 'road', 10, 1, 30, 0.95, 0.45, 0.05, 8000),
  edge('road-mombasa-rail', 'port-mombasa', 'rail-mombasa', 'road', 5, 0.5, 10, 0.95, 0.2, 0.03, 5000),
  edge('road-rail-mombasa-port', 'rail-mombasa', 'port-mombasa', 'road', 5, 0.5, 10, 0.95, 0.2, 0.03, 5000),

  // Factory ↔ Port / DC connections
  edge('road-foxconn-shenzhen-port', 'fac-foxconn-shenzhen', 'port-shenzhen', 'road', 30, 1, 50, 0.95, 0.4, 0.05, 10000),
  edge('road-port-shenzhen-foxconn', 'port-shenzhen', 'fac-foxconn-shenzhen', 'road', 30, 1, 50, 0.95, 0.4, 0.05, 10000),
  edge('road-foxconn-zhengzhou-rail', 'fac-foxconn-zhengzhou', 'rail-zhengzhou', 'road', 15, 0.5, 30, 0.95, 0.3, 0.04, 8000),
  edge('road-rail-zhengzhou-foxconn', 'rail-zhengzhou', 'fac-foxconn-zhengzhou', 'road', 15, 0.5, 30, 0.95, 0.3, 0.04, 8000),
  edge('road-tesla-shanghai-port', 'fac-tesla-shanghai', 'port-shanghai', 'road', 50, 1.5, 60, 0.95, 0.35, 0.05, 8000),
  edge('road-samsung-haiphong', 'fac-samsung-vietnam', 'port-haiphong', 'road', 80, 3, 100, 0.88, 0.45, 0.1, 6000),
  edge('road-toyota-nagoya', 'fac-toyota-nagoya', 'port-nagoya', 'road', 40, 1, 50, 0.97, 0.2, 0.03, 5000),
  edge('road-vw-bremerhaven', 'fac-volkswagen-wolfsburg', 'port-bremerhaven', 'road', 250, 4, 200, 0.94, 0.2, 0.05, 6000),
  edge('road-boeing-seattle', 'fac-boeing-everett', 'port-seattle', 'road', 60, 1.5, 80, 0.95, 0.2, 0.04, 3000),
  edge('road-posco-busan', 'fac-posco-pohang', 'port-busan', 'road', 100, 2, 120, 0.94, 0.22, 0.05, 8000),
  edge('road-basf-rotterdam', 'fac-basf-ludwigshafen', 'port-rotterdam', 'road', 500, 7, 380, 0.93, 0.22, 0.06, 6000),
  edge('road-tata-mumbai', 'fac-tata-jamshedpur', 'port-mumbai', 'road', 1500, 28, 800, 0.82, 0.5, 0.2, 5000),
  edge('road-detroit-windsor', 'mfg-detroit', 'bx-detroit-windsor', 'road', 5, 1, 20, 0.95, 0.35, 0.05, 8000),
  edge('road-monterrey-laredo', 'mfg-monterrey', 'bx-laredo', 'road', 220, 4, 180, 0.9, 0.35, 0.1, 8000),
  edge('road-juarez-elpaso', 'mfg-juarez', 'bx-el-paso', 'road', 10, 0.5, 25, 0.92, 0.4, 0.08, 6000),
  edge('road-dongguan-shenzhen', 'mfg-dongguan', 'port-shenzhen', 'road', 80, 2, 100, 0.92, 0.45, 0.08, 12000),
  edge('road-suzhou-shanghai', 'mfg-suzhou', 'port-shanghai', 'road', 100, 2, 120, 0.93, 0.4, 0.06, 12000),
  edge('road-pune-mumbai', 'mfg-pune', 'port-mumbai', 'road', 160, 4, 150, 0.88, 0.5, 0.12, 6000),
  edge('road-chennai-mfg', 'mfg-chennai', 'port-chennai', 'road', 50, 2, 80, 0.9, 0.45, 0.08, 5000),
  edge('road-rayong-laemchabang', 'mfg-rayong', 'port-laemchabang', 'road', 30, 1, 40, 0.94, 0.3, 0.05, 8000),
  edge('road-batam-singapore', 'mfg-batam', 'port-singapore', 'maritime', 25, 1, 30, 0.95, 0.15, 0.03, 10000),
  edge('road-hanoi-haiphong', 'mfg-hanoi', 'port-haiphong', 'road', 100, 3, 120, 0.88, 0.42, 0.1, 6000),
  edge('road-istanbul-mfg', 'mfg-istanbul', 'rail-istanbul', 'road', 30, 1, 40, 0.93, 0.3, 0.06, 5000),
  edge('road-reliance-mundra', 'fac-reliance-jamnagar', 'port-mundra', 'road', 120, 3, 100, 0.9, 0.35, 0.08, 8000),
  edge('road-sinopec-shanghai', 'fac-sinopec-nanjing', 'port-shanghai', 'road', 300, 5, 250, 0.92, 0.38, 0.08, 8000),

  // Granary connections
  edge('road-gran-santos-port', 'gran-santos-br', 'port-santos', 'road', 5, 0.5, 10, 0.97, 0.2, 0.02, 20000),
  edge('road-port-santos-gran', 'port-santos', 'gran-santos-br', 'road', 5, 0.5, 10, 0.97, 0.2, 0.02, 20000),
  edge('road-gran-paranagua-port', 'gran-paranagua', 'port-santos', 'road', 450, 8, 300, 0.88, 0.35, 0.1, 10000),
  edge('road-gran-rosario-ba', 'gran-rosario', 'port-buenosaires', 'road', 300, 5, 200, 0.9, 0.3, 0.08, 12000),
  edge('road-gran-neworleans-houston', 'gran-newOrleans', 'port-houston', 'road', 550, 8, 350, 0.9, 0.3, 0.08, 10000),
  edge('road-gran-vancouver-port', 'gran-vancouver', 'port-vancouver', 'road', 10, 0.5, 15, 0.97, 0.15, 0.02, 15000),
  edge('road-gran-odesa-constanta', 'gran-odesa', 'gran-constanta', 'maritime', 600, 24, 400, 0.75, 0.4, 0.35, 8000),
  edge('road-gran-rouen-lehavre', 'gran-rouen', 'port-lehavre', 'road', 100, 2, 80, 0.95, 0.2, 0.04, 8000),
  edge('road-gran-mundra-port', 'gran-mundra-in', 'port-mundra', 'road', 5, 0.5, 10, 0.95, 0.2, 0.03, 10000),
  edge('road-gran-durban-port', 'gran-durban-za', 'port-durban', 'road', 5, 0.5, 10, 0.95, 0.2, 0.03, 8000),
  edge('road-gran-geelong-melbourne', 'gran-geelong', 'port-melbourne', 'road', 75, 1.5, 60, 0.95, 0.15, 0.03, 8000),
  edge('road-gran-fremantle-port', 'gran-fremantle', 'rail-perth', 'road', 20, 0.5, 25, 0.95, 0.15, 0.03, 6000),
  edge('road-gran-duluth-chicago', 'gran-duluth', 'rail-chicago', 'rail', 700, 14, 400, 0.9, 0.2, 0.06, 10000),
  edge('road-gran-thunderbay-montreal', 'gran-thunderbay', 'port-montreal', 'rail', 1800, 30, 800, 0.88, 0.22, 0.08, 8000),
  edge('road-gran-novorossiysk-port', 'gran-novorossiysk', 'port-stpetersburg', 'rail', 2200, 48, 1000, 0.78, 0.35, 0.25, 5000),

  // Border crossing connections
  edge('road-laredo-dallas', 'bx-laredo', 'rail-dallas', 'road', 700, 10, 450, 0.91, 0.3, 0.08, 10000),
  edge('road-dallas-laredo', 'rail-dallas', 'bx-laredo', 'road', 700, 10, 450, 0.91, 0.3, 0.08, 10000),
  edge('road-windsor-chicago', 'bx-detroit-windsor', 'dc-chicago', 'road', 450, 6, 300, 0.92, 0.28, 0.06, 10000),
  edge('road-chicago-windsor', 'dc-chicago', 'bx-detroit-windsor', 'road', 450, 6, 300, 0.92, 0.28, 0.06, 10000),
  edge('road-dover-london', 'bx-dover-calais', 'dc-london', 'road', 120, 2, 100, 0.94, 0.25, 0.04, 10000),
  edge('road-london-dover', 'dc-london', 'bx-dover-calais', 'road', 120, 2, 100, 0.94, 0.25, 0.04, 10000),
  edge('road-calais-rotterdam', 'bx-dover-calais', 'port-rotterdam', 'road', 400, 5, 280, 0.93, 0.22, 0.05, 8000),
  edge('road-rotterdam-calais', 'port-rotterdam', 'bx-dover-calais', 'road', 400, 5, 280, 0.93, 0.22, 0.05, 8000),
  edge('road-khorgos-zhengzhou', 'bx-khorgos', 'rail-zhengzhou', 'rail', 3500, 72, 1500, 0.82, 0.3, 0.22, 6000),
  edge('road-zhengzhou-khorgos', 'rail-zhengzhou', 'bx-khorgos', 'rail', 3500, 72, 1500, 0.82, 0.3, 0.22, 6000),
  edge('road-elpaso-dallas', 'bx-el-paso', 'rail-dallas', 'road', 900, 12, 550, 0.9, 0.25, 0.08, 8000),
  edge('road-dallas-elpaso', 'rail-dallas', 'bx-el-paso', 'road', 900, 12, 550, 0.9, 0.25, 0.08, 8000),

  // Inland port connections
  edge('road-ip-kansas-chicago', 'ip-kansas', 'dc-chicago', 'road', 800, 11, 500, 0.91, 0.25, 0.06, 10000),
  edge('road-chicago-ip-kansas', 'dc-chicago', 'ip-kansas', 'road', 800, 11, 500, 0.91, 0.25, 0.06, 10000),
  edge('road-ip-madrid-valencia', 'ip-madrid', 'port-valencia', 'road', 350, 5, 250, 0.93, 0.2, 0.05, 8000),
  edge('road-valencia-ip-madrid', 'port-valencia', 'ip-madrid', 'road', 350, 5, 250, 0.93, 0.2, 0.05, 8000),
  edge('road-ip-nagpur-mumbai', 'ip-nagpur', 'port-mumbai', 'road', 850, 16, 500, 0.85, 0.45, 0.15, 5000),
  edge('road-mumbai-ip-nagpur', 'port-mumbai', 'ip-nagpur', 'road', 850, 16, 500, 0.85, 0.45, 0.15, 5000),
  edge('road-ip-duisburg-rotterdam', 'ip-duisburg', 'port-rotterdam', 'road', 220, 4, 180, 0.95, 0.18, 0.04, 10000),
  edge('road-rotterdam-ip-duisburg', 'port-rotterdam', 'ip-duisburg', 'road', 220, 4, 180, 0.95, 0.18, 0.04, 10000),
  edge('road-ip-kampala-mombasa', 'ip-kampala', 'port-mombasa', 'road', 900, 20, 600, 0.78, 0.4, 0.25, 3000),
  edge('road-mombasa-ip-kampala', 'port-mombasa', 'ip-kampala', 'road', 900, 20, 600, 0.78, 0.4, 0.25, 3000),

  // Pipeline
  edge('pipe-dammam-dubai', 'port-dammam', 'port-dubai', 'pipeline', 600, 48, 200, 0.95, 0.1, 0.08, 100000),
  edge('pipe-jamnagar-mundra', 'fac-reliance-jamnagar', 'port-mundra', 'pipeline', 120, 12, 50, 0.96, 0.08, 0.05, 80000),
  edge('pipe-houston-dallas', 'port-houston', 'rail-dallas', 'pipeline', 400, 24, 150, 0.94, 0.1, 0.06, 90000),
];

export function seedGraph(): void {
  logisticsGraph.loadNodes(SEED_NODES);
  logisticsGraph.loadEdges(SEED_EDGES);
}

export function getSeedStats(): { nodes: number; edges: number } {
  return {
    nodes: SEED_NODES.length,
    edges: SEED_EDGES.length,
  };
}
