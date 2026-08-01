import { appSecrets, database } from "../../../lib/runtime";

type Poi = { name: string; lat: number; lon: number; address: string; category: string; tel?: string; imageUrl?: string; mapUrl?: string };
type Recommendation = {
  id: string; name: string; category: string; address: string; distanceKm: number | null;
  durationMin: number | null; weather: string; temperature: number | null; mapUrl: string; source: string;
  imageUrl: string | null;
};

function clean(value: unknown, max = 100) { return String(value ?? "").trim().slice(0, max); }
function plain(value: unknown, max = 100) { return clean(value, max).replace(/<[^>]*>/g, "").replaceAll("&amp;", "&"); }
function bad(message: string, status = 400) { return Response.json({ error: message }, { status }); }
function haversine(lat1: number, lon1: number, lat2: number, lon2: number) {
  const toRad = (value: number) => value * Math.PI / 180;
  const dLat = toRad(lat2 - lat1); const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
function weatherText(code: number) {
  if (code === 0) return "맑음";
  if ([1, 2].includes(code)) return "대체로 맑음";
  if (code === 3) return "흐림";
  if ([45, 48].includes(code)) return "안개";
  if ([51, 53, 55, 56, 57].includes(code)) return "이슬비";
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return "비";
  if ([71, 73, 75, 77, 85, 86].includes(code)) return "눈";
  if ([95, 96, 99].includes(code)) return "천둥번개";
  return "날씨 확인 중";
}
function parsePoi(raw: any, category: string): Poi | null {
  const lat = Number(raw?.frontLat ?? raw?.noorLat ?? raw?.lat);
  const lon = Number(raw?.frontLon ?? raw?.noorLon ?? raw?.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const parts = [raw?.upperAddrName, raw?.middleAddrName, raw?.lowerAddrName, raw?.detailAddrName].filter(Boolean);
  return {
    name: clean(raw?.name || raw?.poiName, 80), lat, lon,
    address: clean(raw?.newAddressList?.newAddress?.[0]?.fullAddressRoad || parts.join(" "), 180),
    category: clean(raw?.middleBizName || raw?.lowerBizName || category, 40), tel: clean(raw?.telNo, 30),
  };
}
async function searchTmap(keyword: string, lat: number, lon: number, key: string) {
  const url = new URL("https://apis.openapi.sk.com/tmap/pois");
  url.search = new URLSearchParams({
    version: "1", searchKeyword: keyword, searchType: "all", page: "1", count: "8",
    resCoordType: "WGS84GEO", reqCoordType: "WGS84GEO", centerLat: String(lat), centerLon: String(lon), radius: "100",
  }).toString();
  const response = await fetch(url, { headers: { Accept: "application/json", appKey: key }, signal: AbortSignal.timeout(12000) });
  if (!response.ok) return [] as Poi[];
  const data = await response.json() as any;
  const value = data?.searchPoiInfo?.pois?.poi;
  const rows = Array.isArray(value) ? value : value ? [value] : [];
  return rows.map((item: any) => parsePoi(item, keyword)).filter(Boolean) as Poi[];
}
async function naverImage(query: string, clientId: string, clientSecret: string) {
  try {
    const url = new URL("https://openapi.naver.com/v1/search/image");
    url.search = new URLSearchParams({ query, display: "1", sort: "sim", filter: "large" }).toString();
    const response = await fetch(url, { headers: { "X-Naver-Client-Id": clientId, "X-Naver-Client-Secret": clientSecret }, signal: AbortSignal.timeout(10000) });
    if (!response.ok) return "";
    const data = await response.json() as any;
    return clean(data?.items?.[0]?.thumbnail || data?.items?.[0]?.link, 1000);
  } catch { return ""; }
}
async function searchNaver(keyword: string, homeAddress: string, clientId: string, clientSecret: string) {
  const url = new URL("https://openapi.naver.com/v1/search/local.json");
  url.search = new URLSearchParams({ query: `${homeAddress} ${keyword}`.trim(), display: "5", sort: "random" }).toString();
  const response = await fetch(url, { headers: { "X-Naver-Client-Id": clientId, "X-Naver-Client-Secret": clientSecret }, signal: AbortSignal.timeout(12000) });
  if (!response.ok) return [] as Poi[];
  const data = await response.json() as any;
  const items = Array.isArray(data?.items) ? data.items : [];
  return Promise.all(items.map(async (item: any) => {
    const lon = Number(item?.mapx) / 10000000; const lat = Number(item?.mapy) / 10000000;
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    const name = plain(item?.title, 80);
    return { name, lat, lon, address: plain(item?.roadAddress || item?.address, 180), category: plain(item?.category || keyword, 50), tel: clean(item?.telephone, 30), imageUrl: await naverImage(`${name} ${plain(item?.roadAddress || item?.address, 80)}`, clientId, clientSecret) } satisfies Poi;
  })).then((rows) => rows.filter(Boolean) as Poi[]);
}
async function kakaoImage(query: string, key: string) {
  try {
    const url = new URL("https://dapi.kakao.com/v2/search/image");
    url.search = new URLSearchParams({ query, size: "1", sort: "accuracy" }).toString();
    const response = await fetch(url, { headers: { Authorization: `KakaoAK ${key}` }, signal: AbortSignal.timeout(10000) });
    if (!response.ok) return "";
    const data = await response.json() as any;
    return clean(data?.documents?.[0]?.thumbnail_url || data?.documents?.[0]?.image_url, 1000);
  } catch { return ""; }
}
async function searchKakao(keyword: string, lat: number, lon: number, key: string) {
  const url = new URL("https://dapi.kakao.com/v2/local/search/keyword.json");
  url.search = new URLSearchParams({ query: keyword, x: String(lon), y: String(lat), sort: "distance", size: "15" }).toString();
  const response = await fetch(url, { headers: { Authorization: `KakaoAK ${key}` }, signal: AbortSignal.timeout(12000) });
  if (!response.ok) return [] as Poi[];
  const data = await response.json() as any;
  const items = Array.isArray(data?.documents) ? data.documents : [];
  return Promise.all(items.slice(0, 8).map(async (item: any) => {
    const itemLat = Number(item?.y); const itemLon = Number(item?.x);
    if (!Number.isFinite(itemLat) || !Number.isFinite(itemLon)) return null;
    const name = plain(item?.place_name, 80);
    const address = plain(item?.road_address_name || item?.address_name, 180);
    const imageUrl = await kakaoImage(`${name} ${address}`, key) || await kakaoImage(`${keyword} ${address.split(" ").slice(0, 2).join(" ")}`, key);
    return {
      name, lat: itemLat, lon: itemLon, address,
      category: plain(item?.category_name || keyword, 60), tel: clean(item?.phone, 30),
      imageUrl,
      mapUrl: clean(item?.place_url, 1000).replace(/^http:/, "https:") || `https://map.kakao.com/link/search/${encodeURIComponent(name)}`,
    } satisfies Poi;
  })).then((rows) => rows.filter(Boolean) as Poi[]);
}
async function geocodeKakao(address: string, key: string) {
  const headers = { Authorization: `KakaoAK ${key}` };
  const addressUrl = new URL("https://dapi.kakao.com/v2/local/search/address.json");
  addressUrl.search = new URLSearchParams({ query: address, size: "5" }).toString();
  let response = await fetch(addressUrl, { headers, signal: AbortSignal.timeout(12000) });
  if (response.ok) {
    const data = await response.json() as any;
    const item = Array.isArray(data?.documents) ? data.documents[0] : null;
    const lat = Number(item?.y); const lon = Number(item?.x);
    if (item && Number.isFinite(lat) && Number.isFinite(lon)) {
      return { address: plain(item?.road_address?.address_name || item?.address_name || address, 180), lat, lon };
    }
  }
  const keywordUrl = new URL("https://dapi.kakao.com/v2/local/search/keyword.json");
  keywordUrl.search = new URLSearchParams({ query: address, size: "5" }).toString();
  response = await fetch(keywordUrl, { headers, signal: AbortSignal.timeout(12000) });
  if (!response.ok) return null;
  const data = await response.json() as any;
  const item = Array.isArray(data?.documents) ? data.documents[0] : null;
  const lat = Number(item?.y); const lon = Number(item?.x);
  return item && Number.isFinite(lat) && Number.isFinite(lon)
    ? { address: plain(item?.road_address_name || item?.address_name || address, 180), lat, lon }
    : null;
}
async function routeInfo(startLat: number, startLon: number, poi: Poi, key: string) {
  if (!key) return null;
  try {
    const response = await fetch("https://apis.openapi.sk.com/tmap/routes?version=1&format=json", {
      method: "POST",
      headers: { "content-type": "application/json", Accept: "application/json", appKey: key },
      body: JSON.stringify({
        startX: String(startLon), startY: String(startLat), endX: String(poi.lon), endY: String(poi.lat),
        reqCoordType: "WGS84GEO", resCoordType: "WGS84GEO", searchOption: "0", trafficInfo: "Y",
      }),
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) return null;
    const data = await response.json() as any;
    const props = data?.features?.[0]?.properties || data?.properties || {};
    const distance = Number(props.totalDistance); const time = Number(props.totalTime);
    return Number.isFinite(distance) && Number.isFinite(time)
      ? { distanceKm: Math.round(distance / 100) / 10, durationMin: Math.max(1, Math.round(time / 60)) }
      : null;
  } catch { return null; }
}
async function weatherAt(lat: number, lon: number) {
  try {
    const url = new URL("https://api.open-meteo.com/v1/forecast");
    url.search = new URLSearchParams({ latitude: String(lat), longitude: String(lon), current: "temperature_2m,weather_code", timezone: "Asia/Seoul" }).toString();
    const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) return { weather: "날씨 확인 중", temperature: null };
    const data = await response.json() as any;
    const code = Number(data?.current?.weather_code); const temp = Number(data?.current?.temperature_2m);
    return { weather: weatherText(code), temperature: Number.isFinite(temp) ? Math.round(temp) : null };
  } catch { return { weather: "날씨 확인 중", temperature: null }; }
}
function fallback(interests: string[], lat: number, lon: number, weather: string, temperature: number | null): Recommendation[] {
  return interests.slice(0, 4).map((interest, index) => ({
    id: `fallback-${index}`, name: `${interest} 주변 인기 장소 찾기`, category: interest, address: "지도를 열어 가까운 장소를 확인하세요.",
    distanceKm: null, durationMin: null, weather, temperature,
    mapUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(interest)}&query_place_id=`, source: "주변 검색",
    imageUrl: null,
  }));
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const userId = clean(url.searchParams.get("userId"), 80); const groupId = clean(url.searchParams.get("groupId"), 80);
    if (!userId || !groupId) return bad("사용자와 모임을 확인해 주세요.");
    const db = database();
    const allowed = await db.prepare("SELECT 1 AS ok FROM group_members_v3 WHERE group_id=? AND user_id=?").bind(groupId, userId).first();
    if (!allowed) return bad("모임을 확인해 주세요.", 403);
    const [user, group] = await Promise.all([
      db.prepare("SELECT home_address,home_lat,home_lon FROM users_v3 WHERE id=?").bind(userId).first<any>(),
      db.prepare("SELECT interests FROM groups_v3 WHERE id=?").bind(groupId).first<any>(),
    ]);
    const rawLat = user?.home_lat; const rawLon = user?.home_lon;
    const lat = rawLat === null || rawLat === undefined || rawLat === "" ? Number.NaN : Number(rawLat);
    const lon = rawLon === null || rawLon === undefined || rawLon === "" ? Number.NaN : Number(rawLon);
    const homeAddress = clean(user?.home_address, 160);
    let interests: string[] = ["레저", "커피", "식사", "핫플"];
    try { const parsed = JSON.parse(String(group?.interests || "[]")); if (Array.isArray(parsed) && parsed.length) interests = parsed.slice(0, 4); } catch { /* defaults */ }
    if (!homeAddress || !Number.isFinite(lat) || !Number.isFinite(lon)) {
      return Response.json({ needsLocation: true, interests, recommendations: [] });
    }
    const secrets = await appSecrets();
    const homeWeather = await weatherAt(lat, lon);
    const useKakao = Boolean(secrets.kakaoRestApiKey);
    const useNaver = !useKakao && Boolean(secrets.naverClientId && secrets.naverClientSecret);
    if (!useKakao && !useNaver && !secrets.tmap) return Response.json({ needsLocation: false, interests, recommendations: fallback(interests, lat, lon, homeWeather.weather, homeWeather.temperature), warning: "장소 검색 키가 연결되지 않아 지도 검색으로 대신 표시했어요." });
    const searches = await Promise.all(interests.map((interest) => useKakao
      ? searchKakao(interest, lat, lon, secrets.kakaoRestApiKey).catch(() => [])
      : useNaver
        ? searchNaver(interest, homeAddress, secrets.naverClientId, secrets.naverClientSecret).catch(() => [])
        : searchTmap(interest, lat, lon, secrets.tmap).catch(() => [])));
    const unique = new Map<string, Poi>();
    searches.forEach((items) => items.forEach((poi) => { const key = `${poi.name}-${poi.lat.toFixed(5)}-${poi.lon.toFixed(5)}`; if (!unique.has(key)) unique.set(key, poi); }));
    const nearest = [...unique.values()].filter((poi) => haversine(lat, lon, poi.lat, poi.lon) <= 100).sort((a, b) => haversine(lat, lon, a.lat, a.lon) - haversine(lat, lon, b.lat, b.lon)).slice(0, 4);
    if (!nearest.length) return Response.json({ needsLocation: false, interests, recommendations: fallback(interests, lat, lon, homeWeather.weather, homeWeather.temperature), warning: "주변 장소 검색 결과가 없어 지도 검색으로 표시했어요." });
    const recommendations = await Promise.all(nearest.map(async (poi, index) => {
      const straight = haversine(lat, lon, poi.lat, poi.lon);
      const [route, weather] = await Promise.all([routeInfo(lat, lon, poi, secrets.tmap), weatherAt(poi.lat, poi.lon)]);
      const distanceKm = route?.distanceKm ?? Math.round(straight * 1.25 * 10) / 10;
      const durationMin = route?.durationMin ?? Math.max(3, Math.round(distanceKm / 35 * 60));
      return {
        id: `poi-${index}-${poi.lat}-${poi.lon}`, name: poi.name || "추천 장소", category: poi.category,
        address: poi.address || "주소 정보 없음", distanceKm, durationMin, weather: weather.weather,
        temperature: weather.temperature,
        mapUrl: poi.mapUrl || (useKakao ? `https://map.kakao.com/link/search/${encodeURIComponent(poi.name)}` : useNaver ? `https://map.naver.com/p/search/${encodeURIComponent(poi.name)}` : `https://www.google.com/maps/search/?api=1&query=${poi.lat},${poi.lon}`),
        source: useKakao ? "KAKAO" : useNaver ? "NAVER" : "TMAP", imageUrl: poi.imageUrl || null,
      } satisfies Recommendation;
    }));
    return Response.json({ needsLocation: false, interests, recommendations });
  } catch (error) {
    return bad(error instanceof Error ? error.message : "추천 장소를 불러오지 못했어요.", 500);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({})) as Record<string, unknown>;
    const userId = clean(body.userId, 80); const groupId = clean(body.groupId, 80); const address = clean(body.address, 160);
    if (!userId || !groupId || !address) return bad("주소를 입력해 주세요.");
    const allowed = await database().prepare("SELECT 1 AS ok FROM group_members_v3 WHERE group_id=? AND user_id=?").bind(groupId, userId).first();
    if (!allowed) return bad("모임을 확인해 주세요.", 403);
    const secrets = await appSecrets();
    if (secrets.kakaoRestApiKey) {
      const found = await geocodeKakao(address, secrets.kakaoRestApiKey);
      if (!found) return bad("주소 검색 결과가 없어요. 현재 위치 사용을 눌러 주세요.", 404);
      return Response.json(found);
    }
    const key = secrets.tmap;
    if (!key) return bad("주소 검색을 위해 카카오 REST API 키를 연결해 주세요.", 503);
    const url = new URL("https://apis.openapi.sk.com/tmap/pois");
    url.search = new URLSearchParams({ version: "1", searchKeyword: address, searchType: "all", page: "1", count: "5", resCoordType: "WGS84GEO", reqCoordType: "WGS84GEO" }).toString();
    const response = await fetch(url, { headers: { Accept: "application/json", appKey: key }, signal: AbortSignal.timeout(12000) });
    if (!response.ok) return bad("TMAP에서 주소를 찾지 못했어요.", 502);
    const data = await response.json() as any; const value = data?.searchPoiInfo?.pois?.poi; const rows = Array.isArray(value) ? value : value ? [value] : [];
    const poi = rows.map((item: any) => parsePoi(item, "주소")).find(Boolean) as Poi | undefined;
    if (!poi) return bad("주소 검색 결과가 없어요. 현재 위치 사용을 눌러 주세요.", 404);
    return Response.json({ address: poi.address || address, lat: poi.lat, lon: poi.lon });
  } catch (error) {
    return bad(error instanceof Error ? error.message : "주소를 찾지 못했어요.", 500);
  }
}
