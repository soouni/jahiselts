import clubLogo from './assets/parnjoe-jahiselts.webp';
import { Modal, Field, ToastContext } from './ui/Modal';
import { ClubMembers } from './ui/ClubMembers';
import type { HuntPersonCategory, HuntPersonCategoryTarget } from './hunt/personCategory';
import { icons } from './ui/kindIcons';
import { composeHuntMarkers } from './hunt/composeMarkers';
import { matchingParticipant } from './hunt/roster';
import { offlineMapMessage } from './offlineSummary';
import { nearestEntryLabel } from './nearest';
import { WeatherPanel } from './WeatherPanel';
import { MapWindSlider, useMapWindForecast } from './ui/MapWindForecast';
import { parnjoeWindUrl, windIsCurrent, type WindReading } from './hunt/wind';
import { PersonalNavigation } from './hunt/PersonalNavigation';
import { clearParking } from './hunt/parking';
import {
  placeHuntParticipant,
  listRoster,
  saveHuntPersonCategory,
  removeUnlinkedRosterPerson,
  renameUnlinkedRosterPerson,
  type RosterPerson,
  listHunts,
  huntPeople,
  huntPositions,
  huntChoices,
  huntLocations,
  addHuntPerson,
  removeHuntPerson,
  updateHuntParticipantRole,
  assignHuntPosition,
  moveHuntPosition,
  confirmMyHuntPosition,
  claimHuntPosition,
  shareMyHuntLocation,
  stopMyHuntLocation,
  type ClubChoice,
  type HuntRow,
  type HuntPersonRow,
  type HuntPositionRow,
  type HuntLocationRow,
} from './hunt/api';
import type { HuntMapMarker } from './Map';
import { HuntPlanner } from './hunt/HuntPlanner';
import { distanceAndBearing, normalizedHeading, relativeBearing } from './hunt/navigation';
import { MapLegend } from './MapLegend';
import { placeSymbolSize, placeTypes, symbolUrl } from './placeSymbols';
import { PasswordLogin, PasswordSettings, UsernameSettings } from './PasswordForms';
import { OfficialSearch } from './OfficialSearch';
import type { OfficialPlace } from './gazetteerSearch';
import { ObjectColorPicker, ObjectWidthPicker } from './ObjectColorPicker';
import { mapColor, colorName, mapWidth } from './mapColors';
import { dateLocal, tallinnISO, localFromISO } from './time';
import { downloadGarminGpx } from './gpx';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  MapPinned,
  Trees,
  Ruler,
  MapPin,
  Layers,
  Search,
  LocateFixed,
  X,
  ChevronRight,
  ArrowLeft,
  LogIn,
  LogOut,
  Menu,
  Settings,
  UserRound,
  Users,
  Download,
  Trash2,
  Pencil,
  RotateCcw,
  Check,
  Lock,
  ShieldCheck,
  LoaderCircle,
  Info,
  Navigation,
  Wind,
  CloudSun,
  CalendarDays,
  SlidersHorizontal,
  Plus,
} from 'lucide-react';
import { HuntActionDock, MapActionDock } from './ui/ActionDocks';
import {useMapFollow} from './ui/useMapFollow';
import './ui/phoneMap.css';
import {
  readLastOfflinePosition,
  readOfflinePosition,
  saveOfflinePosition,
  clearOfflinePosition,
  type OfflinePosition,
} from './hunt/offlinePosition';
import { gpsUsable, canConfirmGps } from './hunt/reliability';
import { useHuntRealtime } from './hunt/useHuntRealtime';
import { MapCanvas, type MapHandle } from './Map';
import { db, getMembership, loadEntries, saveEntry, removeEntry, photos, uploadPhoto } from './api';
import {
  type Entry,
  type Kind,
  type Member,
  type Geometry,
  type Filters,
  kinds,
  species,
  signs,
  freshness,
  initialFilters,
  allLayers,
  label,
  canEdit,
  errorMessage,
} from './types';
export function App({ startLogin = false, onCodeEntry }: { startLogin?: boolean; onCodeEntry?: () => void }) {
  const map = useRef<MapHandle>(null);
  const [offlineTiles, setOfflineTiles] = useState(0);
  const [offlineReady, setOfflineReady] = useState(false);
  const [offlineShellError, setOfflineShellError] = useState('');
  const [offlinePackage, setOfflinePackage] = useState<{
    name: string;
    base: string;
    completed: number;
    failed: number;
    total: number;
    preparedAt: string;
  } | null>(null);
  const [offlineProgress, setOfflineProgress] = useState<{ completed: number; failed: number; total: number } | null>(
    null,
  );
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const offlineMapSummary = offlineMapMessage(offlineProgress, offlinePackage, offlineTiles);
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    let active = true;
    const handle = (event: MessageEvent) => {
      if (!active) return;
      if (event.data?.type === 'OFFLINE_MAP_STATUS') {
        setOfflineTiles(event.data.count || 0);
        setOfflinePackage(event.data.metadata || null);
      }
      if (event.data?.type === 'OFFLINE_MAP_PROGRESS')
        setOfflineProgress({
          completed: event.data.completed || 0,
          failed: event.data.failed || 0,
          total: event.data.total || 0,
        });
      if (event.data?.type === 'OFFLINE_MAP_ERROR') {
        setOfflineProgress(null);
        show('Kaardi salvestamine ebaõnnestus. Kontrolli ühendust ja seadme vaba salvestusruumi.');
      }
      if (event.data?.type === 'OFFLINE_MAP_READY') {
        setOfflinePackage(event.data.metadata || null);
        setOfflineProgress(null);
        status();
      }
      if (event.data?.type === 'OFFLINE_MAP_CLEARED') {
        setOfflineTiles(0);
        setOfflinePackage(null);
        setOfflineProgress(null);
      }
      if (event.data?.type === 'OFFLINE_SHELL_READY') {
        setOfflineReady(true);
        setOfflineShellError('');
      }
      if (event.data?.type === 'OFFLINE_SHELL_ERROR') {
        setOfflineReady(false);
        setOfflineShellError('Rakenduse kõiki faile ei saanud salvestada. Proovi võrguühendusega uuesti.');
      }
    };
    const status = () => navigator.serviceWorker.controller?.postMessage({ type: 'OFFLINE_MAP_STATUS' });
    navigator.serviceWorker.addEventListener('message', handle);
    navigator.serviceWorker
      .register(import.meta.env.BASE_URL + 'offline-sw.js', { scope: import.meta.env.BASE_URL })
      .then(() => navigator.serviceWorker.ready)
      .then((registration) => {
        if (active) {
          const scope = new URL(registration.scope);
          const urls = [location.href, ...performance.getEntriesByType('resource').map((entry) => entry.name)].filter(
            (value) => {
              try {
                const url = new URL(value);
                return url.origin === scope.origin && url.pathname.startsWith(scope.pathname);
              } catch {
                return false;
              }
            },
          );
          registration.active?.postMessage({
            type: 'CACHE_APP_SHELL',
            urls: [
              ...new Set([
                scope.href,
                new URL('data/boundary.geojson', scope).href,
                new URL('data/wmts.xml', scope).href,
                ...urls,
              ]),
            ],
          });
          status();
        }
      })
      .catch(() => setOfflineShellError('Võrguvaba kasutust ei saanud selles brauseris ette valmistada.'));
    const online = () => setIsOnline(navigator.onLine);
    window.addEventListener('online', online);
    window.addEventListener('offline', online);
    return () => {
      active = false;
      navigator.serviceWorker.removeEventListener('message', handle);
      window.removeEventListener('online', online);
      window.removeEventListener('offline', online);
    };
  }, []);
  const [entries, setEntries] = useState<Entry[]>([]),
    [member, setMember] = useState<Member | null>(null),
    [uid, setUid] = useState(''),
    [panel, setPanel] = useState(startLogin ? 'login' : ''),
    [base, setBase] = useState('hybriid'),
    [measuring, setMeasuring] = useState(false),
    [enabled, setEnabled] = useState<Kind[]>(allLayers),
    [viewerLayers, setViewerLayers] = useState<Kind[]>(allLayers),
    [boundaryVisible, setBoundaryVisible] = useState(true),
    [ready, setReady] = useState(false),
    [toast, setToast] = useState(''),
    [busy, setBusy] = useState(false),
    [filters, setFilters] = useState<Filters>(initialFilters),
    [query, setQuery] = useState(''),
    [searchMode, setSearchMode] = useState<'club' | 'official'>('club'),
    [officialSelection, setOfficialSelection] = useState<OfficialPlace | null>(null),
    [selected, setSelected] = useState<Entry | null>(null),
    [photoUrls, setPhotoUrls] = useState<string[]>([]),
    [drawing, setDrawing] = useState<Kind | null>(null),
    [drawType, setDrawType] = useState<'Point' | 'LineString' | 'Polygon'>('Point'),
    [geometry, setGeometry] = useState<Geometry | null>(null),
    [editGeometry, setEditGeometry] = useState<Geometry | null>(null),
    [editing, setEditing] = useState<Entry | null>(null),
    [props, setProps] = useState<Record<string, any>>({}),
    [photo, setPhoto] = useState<File | null>(null),
    [newId, setNewId] = useState(''),
    [gps, setGps] = useState<{ coords: number[]; accuracy: number; at: number } | null>(null),
    [locating, setLocating] = useState(false),
    [members, setMembers] = useState<Member[]>([]),
    [trash, setTrash] = useState<Entry[]>([]),
    [email, setEmail] = useState(''),
    [otp, setOtp] = useState(''),
    [otpSent, setOtpSent] = useState(false),
    [loginMethod, setLoginMethod] = useState<'password' | 'email'>('password'),
    [audit, setAudit] = useState<any[]>([]);
  const [overviewOpen, setOverviewOpen] = useState(false),
    [overviewCollapsed, setOverviewCollapsed] = useState(false);
  const [huntDistanceOn, setHuntDistanceOn] = useState(false);
  const [huntPlacingPersonId, setHuntPlacingPersonId] = useState<string | null>(null),
    [huntId, setHuntId] = useState(''),
    [huntChoicesList, setHuntChoicesList] = useState<ClubChoice[]>([]),
    [huntPeopleList, setHuntPeopleList] = useState<HuntPersonRow[]>([]),
    [huntPositionList, setHuntPositionList] = useState<HuntPositionRow[]>([]),
    [huntDriveId, setHuntDriveId] = useState(''),
    [huntEditable, setHuntEditable] = useState(false),
    [huntSelectedId, setHuntSelectedId] = useState<string | null>(null),
    [huntMovingId, setHuntMovingId] = useState<string | null>(null);
  const huntSession = useRef(0);
  const huntActive = useRef(false);
  const [huntMode, setHuntMode] = useState(false),
    [huntMarkers, setHuntMarkers] = useState<HuntMapMarker[]>([]),
    [huntTitle, setHuntTitle] = useState(''),
    [huntLoading, setHuntLoading] = useState(false);
  const [huntDriveArea, setHuntDriveArea] = useState<{ type: 'Polygon'; coordinates: [number, number][][] } | null>(
    null,
  );
  const [activeHunt, setActiveHunt] = useState<HuntRow | null>(null);
  const [huntLocationList, setHuntLocationList] = useState<HuntLocationRow[]>([]);
  const [huntSharing, setHuntSharing] = useState(false);
  const [huntSurface, setHuntSurface] = useState<'position' | 'participants' | 'more' | null>(null);
  useEffect(() => {
    if (panel) {
      setOverviewOpen(false);
      setHuntSurface(null);
    }
  }, [panel]);
  const [huntGpsActive, setHuntGpsActive] = useState(false);
  const [huntGpsError, setHuntGpsError] = useState('');
  const huntGpsWatch = useRef<number | null>(null);
  const [huntGpsFix, setHuntGpsFix] = useState<{ coords: [number, number]; accuracy: number; at: number } | null>(null);
  const [offlinePosition, setOfflinePosition] = useState<OfflinePosition | null>(null);
  const [offlineField, setOfflineField] = useState(false);
  useEffect(() => {
    setOfflinePosition(
      uid
        ? readOfflinePosition(localStorage, uid)
        : !isOnline || offlineField
          ? readLastOfflinePosition(localStorage)
          : null,
    );
  }, [uid, isOnline, offlineField]);
  const fieldUserId = offlineField ? offlinePosition?.userId || uid : uid;
  const [gpsNow, setGpsNow] = useState(Date.now());
  const [huntFollow, setHuntFollow] = useState(false);
  const localFollow = useMapFollow((fix,first) => {
    map.current?.showGps(fix.coords,fix.accuracy);
    map.current?.recenter(fix.coords,first);
  }, (message) => { map.current?.clearGps(); show(message); });
  function stopLocalFollow(){
    if(!localFollow.active)return;
    localFollow.stop();
    if(!huntGpsActive)map.current?.clearGps();
  }
  function stopFollowing(){stopLocalFollow();setHuntFollow(false);}
  function toggleLocalFollow(){
    if(localFollow.active){stopLocalFollow();return;}
    setOfficialSelection(null);
    setOverviewOpen(false);
    setSelected(null);
    setPanel('');
    setGps(null);
    localFollow.toggle();
  }
  useEffect(() => {
    if(huntMode||drawing||measuring||selected||officialSelection||overviewOpen)stopLocalFollow();
  }, [huntMode,drawing,measuring,selected,officialSelection,overviewOpen]);
  useEffect(() => {
    if(!localFollow.active)return;
    const update=()=>setGpsNow(Date.now());
    update(); const timer=window.setInterval(update,1000);
    const hide=()=>{if(document.hidden)stopLocalFollow();};
    document.addEventListener('visibilitychange',hide);
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',hide);};
  }, [localFollow.active]);
  const localFixFresh=gpsUsable(localFollow.fix,localFollow.active,gpsNow);
  useEffect(()=>{
    if(localFollow.active&&localFollow.fix&&!localFixFresh)map.current?.clearGps();
  },[localFollow.active,localFollow.fix,localFixFresh]);
  useEffect(() => {
    if (!huntMode) return;
    const t = window.setInterval(() => setGpsNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [huntMode]);
  const freshGps = gpsUsable(huntGpsFix, huntGpsActive, gpsNow);
  useEffect(()=>{
    if(huntFollow&&freshGps&&huntGpsFix)map.current?.recenter(huntGpsFix.coords);
  },[huntFollow,freshGps,huntGpsFix]);
  useEffect(()=>{if(!huntMode||!huntGpsActive||measuring)setHuntFollow(false);},[huntMode,huntGpsActive,measuring]);
  function toggleHuntFollow(){
    if(huntFollow){setHuntFollow(false);return;}
    if(huntGpsWatch.current===null)toggleHuntGps();
    setHuntFollow(true);
    setHuntSurface(null);
  }
  const confirmGps = canConfirmGps(huntGpsFix, huntGpsActive, gpsNow);
  const myHuntPosition = useMemo(() => {
    const mine = huntPeopleList.find((p) => p.user_id === fieldUserId);
    return mine ? huntPositionList.find((p) => p.assigned_participant_id === mine.id) || null : null;
  }, [huntPeopleList, huntPositionList, fieldUserId]);
  const [mapWindEnabled, setMapWindEnabled] = useState(false);
  const mapWind = useMapWindForecast(!huntMode && mapWindEnabled, isOnline);
  const [windEnabled, setWindEnabled] = useState(false);
  useEffect(() => {
    if (!huntMode) setWindEnabled(false);
  }, [huntMode]);
  const [huntWind, setHuntWind] = useState<WindReading | null>(null);
  const [huntWindError, setHuntWindError] = useState('');
  const [huntWindLoading, setHuntWindLoading] = useState(false);
  useEffect(() => {
    if (!huntMode || !windEnabled || !isOnline) return;
    setHuntWind(null);
    const controller = new AbortController();
    let alive = true;
    const refresh = async () => {
      setHuntWindLoading(true);
      setHuntWindError('');
      try {
        const response = await fetch(parnjoeWindUrl(), { signal: controller.signal });
        if (!response.ok) throw new Error('Ilmateenus ei vastanud.');
        const data = (await response.json()) as {
          current?: { wind_speed_10m?: number; wind_direction_10m?: number; time?: string };
        };
        const speed = data.current?.wind_speed_10m,
          direction = data.current?.wind_direction_10m;
        if (
          typeof speed !== 'number' ||
          typeof direction !== 'number' ||
          !Number.isFinite(speed) ||
          speed < 0 ||
          !Number.isFinite(direction) ||
          direction < 0 ||
          direction > 360
        )
          throw new Error('Tuuleandmed puuduvad.');
        if (alive) setHuntWind({ speed, direction, time: data.current?.time || '', fetchedAt: Date.now() });
      } catch (e) {
        if (alive && !controller.signal.aborted)
          setHuntWindError(e instanceof Error ? e.message : 'Tuuleandmeid ei saanud laadida.');
      } finally {
        if (alive) setHuntWindLoading(false);
      }
    };
    void refresh();
    const interval = window.setInterval(() => void refresh(), 15 * 60 * 1000);
    return () => {
      alive = false;
      controller.abort();
      window.clearInterval(interval);
    };
  }, [huntMode, windEnabled, isOnline]);
  const myHuntNavigation = useMemo(() => {
    const dest = myHuntPosition?.location?.coordinates;
    if (!freshGps || !huntGpsFix || !dest || dest.length !== 2) return null;
    return distanceAndBearing(huntGpsFix.coords, dest as [number, number]);
  }, [huntGpsFix, myHuntPosition, freshGps]);
  const [deviceHeading, setDeviceHeading] = useState<number | null>(null);
  const [compassEnabled, setCompassEnabled] = useState(false);
  const [compassMessage, setCompassMessage] = useState('');
  useEffect(() => {
    if (!huntMode || !compassEnabled) return;
    const handler = (event: DeviceOrientationEvent) => {
      const ios = event as DeviceOrientationEvent & { webkitCompassHeading?: number };
      const heading = normalizedHeading(ios);
      if (heading !== null) setDeviceHeading(heading);
    };
    window.addEventListener('deviceorientationabsolute', handler as EventListener);
    window.addEventListener('deviceorientation', handler);
    return () => {
      window.removeEventListener('deviceorientationabsolute', handler as EventListener);
      window.removeEventListener('deviceorientation', handler);
    };
  }, [huntMode, compassEnabled]);
  async function toggleHuntCompass() {
    if (compassEnabled) {
      setCompassEnabled(false);
      setDeviceHeading(null);
      return;
    }
    try {
      const orientation = DeviceOrientationEvent as typeof DeviceOrientationEvent & {
        requestPermission?: () => Promise<string>;
      };
      if (
        typeof orientation.requestPermission === 'function' &&
        (await orientation.requestPermission()) !== 'granted'
      ) {
        setCompassMessage('Kompassi luba ei antud.');
        return;
      }
      setCompassMessage('');
      setCompassEnabled(true);
    } catch {
      setCompassMessage('Seadme kompass ei ole saadaval või luba puudub.');
    }
  }
  useEffect(() => {
    if (!huntMode) {
      setCompassEnabled(false);
      setDeviceHeading(null);
    }
  }, [huntMode]);
  function stopHuntGps() {
    if (huntGpsWatch.current !== null) {
      navigator.geolocation.clearWatch(huntGpsWatch.current);
      huntGpsWatch.current = null;
    }
    setHuntGpsActive(false);
    setHuntGpsFix(null);
    map.current?.clearGps();
  }
  function openHuntGps() {
    setMeasuring(false);
    setHuntSurface('position');
    if (huntGpsWatch.current === null) toggleHuntGps();
  }
  function toggleHuntGps() {
    if (huntGpsWatch.current !== null) {
      stopHuntGps();
      return;
    }
    if (!navigator.geolocation) {
      setHuntGpsError('See brauser ei toeta GPS-asukohta.');
      return;
    }
    setHuntGpsError('');
    setHuntGpsActive(true);
    huntGpsWatch.current = navigator.geolocation.watchPosition(
      (position) => {
        const fix = {
          coords: [position.coords.longitude, position.coords.latitude] as [number, number],
          accuracy: position.coords.accuracy,
          at: position.timestamp,
        };
        setGpsNow(Date.now());
        setHuntGpsFix(fix);
        map.current?.showGps(fix.coords, fix.accuracy);
        setHuntGpsError('');
      },
      (error) => {
        setHuntGpsError(
          error.code === 1
            ? 'Asukohaluba on keelatud. Luba brauserile asukoha kasutamine.'
            : 'GPS-asukohta ei saanud määrata.',
        );
        stopHuntGps();
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    );
  }
  useEffect(
    () => () => {
      if (huntGpsWatch.current !== null) navigator.geolocation.clearWatch(huntGpsWatch.current);
    },
    [],
  );
  useEffect(() => {
    if (!huntMode || (!uid && !offlineField)) stopHuntGps();
  }, [huntMode, uid, offlineField]);
  const lastSharedAt = useRef(0);
  const inFlightShare = useRef<Promise<unknown>|null>(null);
  const [shareWithGuests,setShareWithGuests]=useState(false);
  useEffect(()=>{setShareWithGuests(false);},[huntId]);
  async function stopHuntSharingOnServer(currentHuntId:string){
    const pending=inFlightShare.current;
    const stop=(pending||Promise.resolve()).catch(()=>{}).then(()=>stopMyHuntLocation(currentHuntId));
    inFlightShare.current=stop;
    try{await stop;}finally{if(inFlightShare.current===stop)inFlightShare.current=null;}
  }
  useEffect(() => {
    if (huntSharing && !huntGpsActive) {
      setHuntSharing(false);
      if (huntId) void stopHuntSharingOnServer(huntId).catch(() => {});
    }
  }, [huntGpsActive, huntSharing, huntId]);
  useEffect(() => {
    if (huntMode && !offlineField)
      setHuntMarkers(composeHuntMarkers(huntPeopleList, huntPositionList, huntLocationList));
  }, [huntMode, offlineField, huntPeopleList, huntPositionList, huntLocationList, Math.floor(gpsNow / 10000)]);
  useEffect(() => {
    if (!offlineField || !offlinePosition) return;
    const remaining = offlinePosition.expiresAt - Date.now();
    const expire = () => {
      clearOfflinePosition(localStorage, uid);
      setOfflinePosition(null);
      void activateHunt();
      show('Salvestatud jahikoht aegus. Ava jaht uuesti võrguühendusega.');
    };
    if (remaining <= 0) {
      expire();
      return;
    }
    const timer = window.setTimeout(expire, remaining);
    return () => clearTimeout(timer);
  }, [offlineField, offlinePosition, uid]);
  useEffect(() => {
    if (
      offlineField ||
      !huntSharing ||
      !freshGps ||
      !huntGpsFix ||
      !huntId ||
      !isOnline ||
      activeHunt?.status!=='active' ||
      inFlightShare.current!==null ||
      Date.now() - lastSharedAt.current < 10000
    )
      return;
    lastSharedAt.current = Date.now();
    const upload=shareMyHuntLocation(
      huntId,
      huntGpsFix.coords,
      huntGpsFix.accuracy,
      deviceHeading,
      new Date(huntGpsFix.at).toISOString(),
      shareWithGuests,
    ).catch(()=>{if(shareWithGuests)show('Asukohta ei saanud külalistele jagada.');});
    inFlightShare.current=upload;
    void upload.finally(()=>{if(inFlightShare.current===upload)inFlightShare.current=null;});
  }, [huntSharing,huntGpsFix,huntId,isOnline,deviceHeading,freshGps,offlineField,activeHunt?.status,shareWithGuests]);
  async function toggleLocationSharing() {
    if (huntSharing) {
      setHuntSharing(false);
      try {
        await stopHuntSharingOnServer(huntId);
        await reloadHuntState();
      } catch (e) {
        show(errorMessage(e));
      }
      return;
    }
    if (!huntGpsActive) toggleHuntGps();
    lastSharedAt.current=0;
    setHuntSharing(true);
  }
  async function confirmMyPosition() {
    if (!myHuntPosition || !huntGpsFix || busy) return;
    if (!canConfirmGps(huntGpsFix, huntGpsActive)) {
      show('Asukoha kinnitamiseks on vaja kuni 30 sekundi vanust GPS-mõõtmist täpsusega vähemalt ±50 m.');
      return;
    }
    if (!isOnline || !huntId) {
      show('Asukoha kinnitamiseks on vaja võrguühendust.');
      return;
    }
    setBusy(true);
    try {
      await confirmMyHuntPosition(
        myHuntPosition.id,
        huntGpsFix.coords,
        huntGpsFix.accuracy,
        new Date(huntGpsFix.at).toISOString(),
      );
      await reloadHuntState();
      show('Sinu asukoht kinnitati.');
    } catch (e) {
      show(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function claimFreePosition() {
    if (!huntId || !activeHunt?.allow_self_selection || busy) return;
    const free = huntPositionList.find((p) => !p.assigned_participant_id);
    if (!free) {
      show('Vabu positsioone ei ole.');
      return;
    }
    setBusy(true);
    try {
      await claimHuntPosition(free.id);
      await reloadHuntState();
      show('Positsioon K' + free.number + ' valiti sulle.');
    } catch (e) {
      show(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  function saveOwnOfflinePosition() {
    if (!uid || !huntId || !myHuntPosition) {
      show('Määra esmalt oma jahikoht.');
      return;
    }
    try {
      setOfflinePosition(
        saveOfflinePosition(localStorage, {
          userId: uid,
          huntId,
          driveId: huntDriveId,
          title: huntTitle,
          number: myHuntPosition.number,
          coordinates: myHuntPosition.location.coordinates,
          base,
        }),
      );
      show('Sinu jahikoht salvestati sellesse seadmesse 12 tunniks.');
    } catch {
      show('Seadme salvestusruum pole saadaval. Jahikohta ei salvestatud.');
    }
  }
  function forgetOfflinePosition() {
    clearOfflinePosition(localStorage, offlinePosition?.userId || uid);
    setOfflinePosition(null);
    if (offlineField) void activateHunt();
  }
  function restoreOwnOfflinePosition() {
    const saved = uid
      ? readOfflinePosition(localStorage, uid)
      : !isOnline
        ? readLastOfflinePosition(localStorage)
        : null;
    if (!saved) {
      setOfflinePosition(null);
      show('Salvestatud jahikoht on aegunud.');
      return;
    }
    setOfflineField(true);
    setHuntChoicesList([]);
    setHuntId('');
    setActiveHunt(null);
    setHuntDriveId(saved.driveId);
    setHuntPeopleList([
      {
        id: 'offline-self',
        hunt_id: saved.huntId,
        user_id: saved.userId,
        display_name: 'Mina',
        role: 'hunter',
        status: 'present',
        roster_id: null,
      },
    ]);
    setHuntPositionList([
      {
        id: 'offline-position',
        drive_id: saved.driveId,
        number: saved.number,
        location: { type: 'Point', coordinates: saved.coordinates },
        assigned_participant_id: 'offline-self',
        confirmed_at: null,
      },
    ]);
    setHuntMarkers([
      {
        id: 'offline-position',
        name: 'Minu salvestatud koht · K' + saved.number,
        role: 'hunter',
        coordinates: saved.coordinates,
      },
    ]);
    setHuntDriveArea(null);
    setHuntTitle(saved.title);
    setHuntEditable(false);
    setBase(['kaart', 'foto', 'hybriid'].includes(saved.base) ? saved.base : 'hybriid');
    setPanel('');
    setHuntMode(true);
    huntActive.current = true;
    setHuntLocationList([]);
    setHuntSharing(false);
    setHuntSurface('position');
    setTimeout(() => map.current?.fitHunt(), 120);
  }
  function downloadOfflineHunt() {
    if (!navigator.serviceWorker?.controller) {
      show('Võrguvaba kaardi ettevalmistamine pole veel saadaval.');
      return;
    }
    const urls = map.current?.offlineUrls(huntDriveArea) || [];
    if (!urls.length) {
      show('Kaardipaanide loendit ei saanud koostada.');
      return;
    }
    setOfflineProgress({ completed: 0, failed: 0, total: urls.length });
    navigator.serviceWorker.controller.postMessage({
      type: 'CACHE_MAP_PACKAGE',
      urls,
      name: activeHunt?.title || 'Jahiala',
      base,
    });
  }
  async function loadHuntIntoField(hunt: HuntRow, preferredDriveId = '') {
    const request = huntSession.current,
      requestUser = user.current;
    const drives = [...hunt.hunt_drives].sort((a, b) => a.sequence - b.sequence),
      drive =
        drives.find((d) => d.status === 'active') ||
        drives.find((d) => d.id === preferredDriveId) ||
        drives.find((d) => d.status !== 'finished') ||
        drives[0];
    if (!drive) throw new Error('Jahil pole ühtegi aju.');
    const [people, positions, locations] = await Promise.all([
      huntPeople(hunt.id),
      huntPositions(drive.id),
      huntLocations(hunt.id),
    ]);
    if (request !== huntSession.current || requestUser !== user.current)
      throw new Error('Kasutaja või jahirežiim on muutunud.');
    setOfflineField(false);
    setActiveHunt(hunt);
    setHuntId(hunt.id);
    setHuntPeopleList(people);
    setHuntPositionList(positions);
    setHuntLocationList(locations);
    setHuntDriveId(drive.id);
    setHuntDriveArea(drive.area_geojson || null);
    setHuntEditable(
      hunt.status !== 'finished' &&
        (member?.role === 'owner' || member?.role === 'admin' || (member?.role === 'member' && hunt.leader_id === uid)),
    );
    setHuntMarkers(composeHuntMarkers(people, positions, locations));
    setHuntTitle(hunt.title + ' · ' + drive.sequence + '. ' + drive.title);
    const saved = readOfflinePosition(localStorage, requestUser);
    if (saved?.huntId === hunt.id) {
      const me = people.find((p) => p.user_id === requestUser),
        own = positions.find((p) => p.assigned_participant_id === me?.id);
      if (!own || hunt.status === 'finished') {
        clearOfflinePosition(localStorage, requestUser);
        setOfflinePosition(null);
      } else
        try {
          setOfflinePosition(
            saveOfflinePosition(localStorage, {
              userId: requestUser,
              huntId: hunt.id,
              driveId: drive.id,
              title: hunt.title + ' · ' + drive.sequence + '. ' + drive.title,
              number: own.number,
              coordinates: own.location.coordinates,
              base,
            }),
          );
        } catch {}
    }
  }
  async function reloadHuntState() {
    if (!huntId || !huntActive.current) throw new Error('Jahirežiim ei ole aktiivne.');
    const hunts = (await listHunts()) as HuntRow[],
      hunt = hunts.find((row) => row.id === huntId);
    if (!hunt) throw new Error('Aktiivset jahti ei leitud.');
    await loadHuntIntoField(hunt, huntDriveId);
  }
  const { syncState, lastSyncAt } = useHuntRealtime(huntMode ? huntId : '', huntDriveId, reloadHuntState);
  async function activateHunt() {
    setMeasuring(false);
    if (huntMode) {
      setOfflineField(false);
      huntActive.current = false;
      huntSession.current++;
      if (huntSharing)
        try {
          await stopHuntSharingOnServer(huntId);
        } catch {}
      stopHuntGps();
      setHuntSharing(false);
      setHuntMode(false);
      setHuntSurface(null);
      setHuntDistanceOn(false);
      setHuntPlacingPersonId(null);
      setHuntId('');
      setActiveHunt(null);
      setHuntLocationList([]);
      setHuntChoicesList([]);
      setHuntMarkers([]);
      setHuntTitle('');
      setHuntSelectedId(null);
      setHuntMovingId(null);
      setHuntPeopleList([]);
      setHuntPositionList([]);
      setHuntDriveId('');
      setHuntDriveArea(null);
      setHuntEditable(false);
      return;
    }
    if (!member) return;
    const request = huntSession.current,
      requestUser = user.current;
    setHuntLoading(true);
    try {
      const hunts = (await listHunts()) as HuntRow[],
        hunt = hunts.find((h) => h.status === 'active');
      if (request !== huntSession.current || requestUser !== user.current) return;
      if (!hunt) {
        setPanel('hunt');
        return;
      }
      await loadHuntIntoField(hunt);
      setPanel('');
      setOverviewOpen(false);
      setSelected(null);
      setEditing(null);
      setHuntSelectedId(null);
      huntActive.current = true;
      setHuntMode(true);
      setTimeout(() => map.current?.fitHunt(), 120);
    } catch (e) {
      show(errorMessage(e));
    } finally {
      setHuntLoading(false);
    }
  }
  const show = (s: string) => setToast(s);
  const user = useRef('');
  async function reloadHuntPositions() {
    if (!huntDriveId || !huntActive.current) return;
    const request = huntSession.current;
    const requestUser = user.current;
    const [positions, locations] = await Promise.all([huntPositions(huntDriveId), huntLocations(huntId)]);
    if (request !== huntSession.current || requestUser !== user.current || !huntActive.current) return;
    setHuntPositionList(positions);
    setHuntLocationList(locations);
    setHuntMarkers(composeHuntMarkers(huntPeopleList, positions, locations));
  }
  async function openHuntRoster() {
    if (!huntMode) return;
    if (huntSurface === 'participants') {
      setHuntSurface(null);
      return;
    }
    setHuntSurface('participants');
    if (offlineField) {
      setHuntChoicesList([{ user_id: fieldUserId, display_name: 'Mina' }]);
      return;
    }
    try {
      setHuntChoicesList(await huntChoices());
    } catch (e) {
      show(errorMessage(e));
    }
  }
  function matchingHuntParticipant(person: ClubChoice) {
    return matchingParticipant(huntPeopleList, person);
  }
  async function toggleHuntRosterPerson(person: ClubChoice, active: boolean) {
    if (!huntEditable || busy || !huntId) return;
    const existing = matchingHuntParticipant(person);
    if (
      !active &&
      existing &&
      huntPositionList.some((p) => p.assigned_participant_id === existing.id) &&
      !window.confirm('Eemaldada ' + person.display_name + ' jahist? Tema positsioon vabastatakse.')
    )
      return;
    setBusy(true);
    try {
      if (active && !existing) await addHuntPerson(huntId, person, 'hunter');
      if (!active && existing) await removeHuntPerson(existing.id);
      const [people, positions] = await Promise.all([huntPeople(huntId), huntPositions(huntDriveId)]);
      setHuntPeopleList(people);
      setHuntPositionList(positions);
      const byId = new Map(people.map((p) => [p.id, p]));
      setHuntMarkers(
        positions.flatMap((p) => {
          const participant = p.assigned_participant_id ? byId.get(p.assigned_participant_id) : null;
          const coords = p.location?.coordinates;
          return participant && coords?.length === 2
            ? [{ id: p.id, name: participant.display_name, role: participant.role, coordinates: coords }]
            : [];
        }),
      );
      setHuntSelectedId(null);
    } catch (e) {
      show(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function changeHuntParticipantRole(participantId: string, role: 'hunter' | 'driver' | 'dog_driver') {
    if (!huntEditable || busy) return;
    setBusy(true);
    try {
      await updateHuntParticipantRole(participantId, role);
      const people = await huntPeople(huntId);
      setHuntPeopleList(people);
      const byId = new Map(people.map((p) => [p.id, p]));
      setHuntMarkers(
        huntPositionList.flatMap((p) => {
          const person = p.assigned_participant_id ? byId.get(p.assigned_participant_id) : null;
          const coords = p.location?.coordinates;
          return person && coords?.length === 2
            ? [{ id: p.id, name: person.display_name, role: person.role, coordinates: coords }]
            : [];
        }),
      );
    } catch (e) {
      show(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function changeHuntAssignment(positionId: string, personId: string) {
    if (!huntEditable || busy || !huntActive.current) return;
    if (personId && huntPositionList.some((p) => p.id !== positionId && p.assigned_participant_id === personId)) {
      show('See jahimees on juba teisel positsioonil. Vabasta esmalt tema senine koht.');
      return;
    }
    setBusy(true);
    try {
      await assignHuntPosition(positionId, personId || null);
      await reloadHuntPositions();
      setHuntSelectedId(null);
      show('Jahimehe positsioon uuendatud.');
    } catch (e) {
      show(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function placeHuntRosterPerson(coords: [number, number]) {
    if (!huntEditable || !huntPlacingPersonId || busy || !huntActive.current) return;
    const personId = huntPlacingPersonId;
    if (huntPositionList.some((p) => p.assigned_participant_id === personId)) {
      setHuntPlacingPersonId(null);
      show('Jahimees on juba kaardile paigutatud.');
      return;
    }
    setBusy(true);
    try {
      await placeHuntParticipant(huntDriveId, personId, coords);
      await reloadHuntPositions();
      setHuntPlacingPersonId(null);
      show('Jahimees paigutatud kaardile.');
    } catch (e) {
      show(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function dragHuntLocation(id: string, coords: [number, number]) {
    if (!huntEditable || busy || !huntActive.current) return;
    setBusy(true);
    try {
      await moveHuntPosition(id, coords);
      await reloadHuntPositions();
    } catch (e) {
      show(errorMessage(e));
      await reloadHuntPositions();
    } finally {
      setBusy(false);
    }
  }
  async function changeHuntLocation(coords: [number, number]) {
    if (!huntEditable || !huntMovingId || busy || !huntActive.current) return;
    setBusy(true);
    try {
      await moveHuntPosition(huntMovingId, coords);
      await reloadHuntPositions();
      setHuntMovingId(null);
      setHuntSelectedId(null);
      show('Jahimehe asukoht muudetud.');
    } catch (e) {
      show(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function refresh() {
    const requestUser = user.current;
    try {
      if (!db || !requestUser) return;
      const m = await getMembership();
      if (user.current !== requestUser) return;
      setMember(m);
      if (!m) {
        clearOfflinePosition(localStorage, requestUser);
        setOfflinePosition(null);
        huntActive.current = false;
        huntSession.current++;
        setHuntMode(false);
        setHuntSharing(false);
        setHuntMarkers([]);
        setEntries([]);
        setSelected(null);
        setPhotoUrls([]);
        setProps({});
        setEditing(null);
        setDrawing(null);
        setMembers([]);
        setAudit([]);
        setTrash([]);
        return;
      }
      const [data, settings] = await Promise.all([
        loadEntries(),
        db.from('club_settings').select('viewer_layers').single(),
      ]);
      if (user.current !== requestUser) return;
      setEntries(data);
      setSelected((current) => (current ? data.find((e) => e.id === current.id) || null : null));
      if (settings.data) setViewerLayers(settings.data.viewer_layers);
      if (!['owner', 'admin'].includes(m.role)) {
        setMembers([]);
        setAudit([]);
        setTrash([]);
      }
    } catch (e) {
      if (user.current === requestUser) show(errorMessage(e));
    }
  }
  useEffect(() => {
    if (!db) return;
    let alive = true;
    async function sessionChange(session: any) {
      if (!alive) return;
      if (!session && !user.current && huntActive.current) return;
      huntActive.current = false;
      huntSession.current++;
      setHuntMode(false);
      setHuntLocationList([]);
      setHuntMarkers([]);
      setHuntTitle('');
      setHuntPeopleList([]);
      setHuntPositionList([]);
      setHuntDriveId('');
      setHuntEditable(false);
      setHuntSelectedId(null);
      setHuntMovingId(null);
      if (!session && user.current) {
        clearOfflinePosition(localStorage, user.current);
        clearParking(localStorage, user.current);
        setOfflinePosition(null);
      }
      setOfflineField(false);
      setHuntSharing(false);
      setHuntGpsFix(null);
      user.current = session?.user?.id || '';
      setUid(user.current);
      setMember(null);
      setEntries([]);
      setSelected(null);
      setPhotoUrls([]);
      setMembers([]);
      setAudit([]);
      setTrash([]);
      if (!session) {
        setProps({});
        setEditing(null);
        setDrawing(null);
        setGeometry(null);
        setEditGeometry(null);
      }
      if (session) {
        try {
          const m = await getMembership();
          if (!alive || user.current !== session.user.id) return;
          setMember(m);
          if (m) {
            await refresh();
            setPanel('');
          } else show('Sellel kontol puudub aktiivne seltsi liikmelisus. Palu adminil oma e-posti aadress lisada.');
        } catch (e) {
          show(errorMessage(e));
        }
      }
    }
    db.auth.getSession().then(({ data, error }) => {
      if (error && alive) show(errorMessage(error));
      sessionChange(data.session);
    });
    const { data } = db.auth.onAuthStateChange((_event, session) => {
      setTimeout(() => {
        if (session?.user?.id === user.current && (_event === 'TOKEN_REFRESHED' || _event === 'USER_UPDATED')) {
          refresh();
          return;
        }
        sessionChange(session);
      }, 0);
    });
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') refresh();
    }, 30000);
    const focus = () => refresh();
    window.addEventListener('focus', focus);
    return () => {
      alive = false;
      data.subscription.unsubscribe();
      clearInterval(timer);
      window.removeEventListener('focus', focus);
    };
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 8500);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    let active = true;
    setPhotoUrls([]);
    if (selected)
      photos(selected)
        .then((p) => {
          if (active) setPhotoUrls(p);
        })
        .catch((e) => show(errorMessage(e)));
    return () => {
      active = false;
    };
  }, [selected]);
  const appState = useRef({ base, role: member?.role || null, count: entries.length });
  appState.current = { base, role: member?.role || null, count: entries.length };
  useEffect(() => {
    const context = (document as any).modelContext;
    if (!context?.registerTool) return;
    const lifecycle = new AbortController();
    for (const tool of [
      {
        name: 'get_hunting_map_state',
        description: 'Read the current base map, membership role and loaded record count.',
        inputSchema: { type: 'object', properties: {}, additionalProperties: false },
        annotations: { readOnlyHint: true, untrustedContentHint: false },
        execute: () => ({ areaCode: 'JAH1000125', ...appState.current }),
      },
      {
        name: 'set_hunting_basemap',
        description: 'Change the visible base map.',
        inputSchema: {
          type: 'object',
          properties: { basemap: { type: 'string', enum: ['kaart', 'foto', 'hybriid'] } },
          required: ['basemap'],
          additionalProperties: false,
        },
        annotations: { readOnlyHint: false, untrustedContentHint: false },
        execute: async (input: any) => {
          if (
            !input ||
            !['kaart', 'foto', 'hybriid'].includes(input.basemap) ||
            Object.keys(input).some((k) => k !== 'basemap')
          )
            throw Error('Invalid base map');
          setBase(input.basemap);
          await new Promise(requestAnimationFrame);
          return { basemap: input.basemap };
        },
      },
    ])
      try {
        Promise.resolve(context.registerTool(tool, { signal: lifecycle.signal })).catch(() => {});
      } catch {}
    return () => lifecycle.abort();
  }, []);
  useEffect(() => {
    if (!drawing) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [drawing]);
  const allowed = member?.role === 'viewer' ? viewerLayers : allLayers;
  const visible = useMemo(
    () =>
      entries.filter((e) => {
        if (!allowed.includes(e.kind) || !enabled.includes(e.kind)) return false;
        if (['area', 'line', 'place'].includes(e.kind)) return true;
        if ((e.kind === 'observation' && !filters.observations) || (e.kind === 'sign' && !filters.signs)) return false;
        if (filters.species && e.properties.species !== filters.species) return false;
        if (e.kind === 'sign' && filters.freshness && e.properties.freshness !== filters.freshness) return false;
        const time = Date.parse(e.properties.observed_at);
        if (
          filters.period !== 'all' &&
          filters.period !== 'custom' &&
          time < Date.now() - Number(filters.period) * 86400000
        )
          return false;
        if (filters.period === 'custom') {
          if (filters.from && time < Date.parse(tallinnISO(filters.from + 'T00:00'))) return false;
          if (filters.to && time >= Date.parse(tallinnISO(filters.to + 'T23:59')) + 60000) return false;
        }
        return true;
      }),
    [entries, filters, enabled, member, viewerLayers],
  );
  const results = entries.filter(
    (e) =>
      allowed.includes(e.kind) &&
      (!query ||
        [label(e), e.properties.alias, e.properties.description]
          .join(' ')
          .toLocaleLowerCase('et')
          .includes(query.toLocaleLowerCase('et'))),
  );
  const geoStatus = gps ? map.current?.boundaryCheck(gps.coords, gps.accuracy) : '';
  const nearest = useMemo(
    () => (gps ? nearestEntryLabel(gps.coords, entries, allowed) : ''),
    [gps, entries, viewerLayers],
  );
  function locate(useForEntry = false) {
    setOfficialSelection(null);
    if (!navigator.geolocation) {
      show('See brauser ei toeta asukoha määramist.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const coords = [p.coords.longitude, p.coords.latitude];
        setGps({ coords, accuracy: p.coords.accuracy, at: p.timestamp });
        map.current?.locate(coords, p.coords.accuracy);
        if (useForEntry) {
          const g = { type: 'Point', coordinates: coords };
          setGeometry(g);
          setEditGeometry(g);
          setProps((v) => ({ ...v, location_source: 'gps', gps_accuracy: p.coords.accuracy }));
        }
        setLocating(false);
      },
      () => {
        setLocating(false);
        show('Asukohta ei saanud määrata. Kontrolli asukohaluba või vali koht kaardil.');
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  }
  function start(kind: Kind, entry?: Entry) {
    setMeasuring(false);
    setOfficialSelection(null);
    setSelected(null);
    setEditing(entry || null);
    setNewId(entry?.id || crypto.randomUUID());
    setProps(
      entry
        ? {
            ...entry.properties,
            ...(['area', 'line'].includes(kind) ? { color: mapColor(kind, entry.properties.color) } : {}),
            time: localFromISO(entry.properties.observed_at || entry.created_at),
          }
        : {
            ...(['area', 'line'].includes(kind)
              ? { color: mapColor(kind), ...(kind === 'line' ? { stroke_width: 2 } : {}) }
              : {}),
            species: kind === 'sign' ? 'Teadmata' : '',
            count: 1,
            time: dateLocal(),
            freshness: 'Teadmata',
            sign_type: signs[0],
            type: kind === 'line' ? 'Siht' : kind === 'area' ? 'Ala' : 'Orientiir',
          },
    );
    setGeometry(entry?.geometry || null);
    setEditGeometry(entry?.geometry || null);
    setPhoto(null);
    setDrawType(
      entry?.geometry.type === 'LineString'
        ? 'LineString'
        : kind === 'area'
          ? 'Polygon'
          : kind === 'line'
            ? 'LineString'
            : 'Point',
    );
    setDrawing(kind);
    setPanel(entry ? 'editor' : '');
  }
  function cancel() {
    setDrawing(null);
    setGeometry(null);
    setEditGeometry(null);
    setEditing(null);
    setPanel('');
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!drawing || !geometry) return;
    setBusy(true);
    let saved = false;
    try {
      const data = { ...props };
      if (drawing === 'area' || drawing === 'line') data.stroke_width = mapWidth(drawing, props.stroke_width);
      if (['observation', 'sign'].includes(drawing)) {
        data.observed_at = tallinnISO(props.time);
        data.observer = editing?.properties.observer || member?.display_name || email;
        if (props.species === 'Muu' && !props.other_species?.trim()) throw Error('Täpsusta muu loomaliik.');
      }
      delete data.time;
      data.location_source = data.location_source || 'map';
      const center = geometry.type === 'Point' ? geometry.coordinates : geometry.coordinates[0];
      data.outside = map.current?.boundaryCheck(Array.isArray(center[0]) ? center[0] : center) === 'Väljaspool jahiala';
      await saveEntry(drawing, newId, editing?.version || 0, data, geometry);
      saved = true;
      if (photo) await uploadPhoto({ kind: drawing, id: newId }, photo);
      cancel();
      await refresh();
      show('Salvestatud seltsi kaardile.');
    } catch (e) {
      if (saved) {
        cancel();
        await refresh();
        show('Kirje salvestati, aga foto lisamine ebaõnnestus. Ava kirje ja lisa foto uuesti.');
      } else show(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function login(e: React.FormEvent) {
    e.preventDefault();
    if (!db) return;
    setBusy(true);
    try {
      if (otpSent) {
        const { error } = await db.auth.verifyOtp({ email: email.trim(), token: otp.trim(), type: 'email' });
        if (error) throw error;
      } else {
        const { error } = await db.auth.signInWithOtp({
          email: email.trim(),
          options: {
            shouldCreateUser: true,
            emailRedirectTo: new URL(import.meta.env.BASE_URL, window.location.origin).href,
          },
        });
        if (error) throw error;
        setOtpSent(true);
        show('Kontrolli e-posti. Sisesta kirjas olev kood või ava sisselogimislink.');
      }
    } catch (e) {
      show(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  const [clubRoster, setClubRoster] = useState<RosterPerson[]>([]);
  const canManageClub = member?.role === 'owner' || member?.role === 'admin';
  async function loadClubMembers() {
    if (!db || !canManageClub) return;
    const requestUser = user.current;
    const [{ data, error }, roster] = await Promise.all([db.from('memberships').select('*').order('display_name'), listRoster()]);
    if (user.current !== requestUser) return;
    if (error) throw error;
    setMembers(data || []);
    setClubRoster(roster);
  }
  async function openClubMembers() {
    if (!canManageClub || busy) return;
    setPanel('members');
    setBusy(true);
    try {
      await loadClubMembers();
    } catch (e) {
      show(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function saveClubCategory(target: HuntPersonCategoryTarget, category: HuntPersonCategory) {
    if (!db || busy || !canManageClub) return false;
    setBusy(true);
    try {
      await saveHuntPersonCategory(target, category);
      if ('rosterId' in target) setClubRoster(rows => rows.map(p => p.id === target.rosterId ? { ...p, hunt_category: category } : p));
      else setMembers(rows => rows.map(p => p.email === target.email ? { ...p, hunt_category: category } : p));
      show('Kuuluvus salvestatud. Kaardi ligipääs jäi samaks.');
      return true;
    } catch (e) {
      show(errorMessage(e));
      return false;
    } finally { setBusy(false); }
  }
  async function renameClubRosterEntry(id: string, expectedName: string, name: string) {
    if (!db || busy || !canManageClub) return false;
    setBusy(true);
    try {
      const display_name = await renameUnlinkedRosterPerson(id, expectedName, name);
      setClubRoster(rows => rows.map(p => p.id === id ? { ...p, display_name } : p));
      show('Nimi salvestatud.');
      return true;
    } catch (e) {
      show(errorMessage(e));
      return false;
    } finally { setBusy(false); }
  }
  async function removeClubRosterEntry(id: string) {
    if (!db || busy || !canManageClub) return false;
    setBusy(true);
    try {
      await removeUnlinkedRosterPerson(id);
      setClubRoster(rows => rows.filter(p => p.id !== id));
      show('Kirje eemaldati jahinimekirjast.');
      return true;
    } catch (e) {
      show(errorMessage(e));
      return false;
    } finally { setBusy(false); }
  }
  async function updateMember(m: { email: string; name: string; role: string }, active = true) {
    if (!db || busy || !canManageClub) return false;
    setBusy(true);
    try {
      const { error } = await db.rpc('admin_member', {
        member_email: m.email.trim().toLowerCase(),
        member_name: m.name,
        member_role: m.role,
        member_active: active,
      });
      if (error) throw error;
      await loadClubMembers();
      show('Kasutaja õigused salvestatud.');
      return true;
    } catch (e) {
      show(errorMessage(e));
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function saveMemberDetails(target: Member, name: string, email: string) {
    if (!db || busy || member?.role !== 'owner') return false;
    setBusy(true);
    try {
      const { error } = await db.rpc('owner_edit_member', {
        current_email: target.email,
        expected_user_id: target.user_id,
        new_name: name,
        new_email: email,
      });
      if (error) throw error;
      await loadClubMembers();
      show('Liikme andmed salvestatud.');
      return true;
    } catch (e) {
      show(errorMessage(e));
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function toggleViewer(k: Kind) {
    if (!db) return;
    const next = viewerLayers.includes(k) ? viewerLayers.filter((x) => x !== k) : [...viewerLayers, k];
    const { error } = await db.rpc('set_viewer_layers', { layers: next });
    if (error) show(errorMessage(error));
    else {
      setViewerLayers(next);
      show('Vaatajate nähtavus uuendatud.');
    }
  }
  async function exportData() {
    setBusy(true);
    try {
      const all = await loadEntries();
      const obj = {
        type: 'FeatureCollection',
        exported_at: new Date().toISOString(),
        source: 'Pärnjõe jahiselts',
        schema_version: 1,
        features: all.map((e) => ({
          type: 'Feature',
          id: e.id,
          geometry: e.geometry,
          properties: {
            ...e.properties,
            kind: e.kind,
            created_at: e.created_at,
            updated_at: e.updated_at,
            created_by: e.created_by,
          },
        })),
      };
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 2)], { type: 'application/geo+json' }));
      a.download = 'parnjoe-seltsiandmed.geojson';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch (e) {
      show(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <ToastContext.Provider value={toast}>
      <main
        className={
          [
            'phone-map-app',
            measuring ? 'is-measuring' : '',
            drawing ? 'is-drawing' : '',
            overviewOpen ? 'overview-is-open' : '',
            huntMode ? 'hunt-active' : '',
            !huntMode && mapWindEnabled && !drawing && !measuring ? 'map-wind-active' : '',
          ]
            .filter(Boolean)
            .join(' ') || undefined
        }
      >
        <MapCanvas
          ref={map}
          selectedEntryId={selected?.id}
          onManualPan={stopFollowing}
          phoneChrome
          wind={
            huntMode && windEnabled
              ? {
                  reading: huntWind,
                  error: !isOnline ? 'Võrguühendus puudub. Tuuleandmeid ei saa uuendada.' : huntWindError,
                  now: gpsNow,
                }
              : !huntMode && mapWindEnabled
                ? { reading: mapWind.reading, error: '', now: mapWind.now }
                : undefined
          }
          huntDriveArea={huntDriveArea}
          huntMarkers={huntMarkers}
          huntDistanceOn={huntDistanceOn}
          huntMode={huntMode}
          huntMoving={Boolean(huntMovingId || huntPlacingPersonId)}
          huntCanDrag={huntEditable && !busy}
          onHuntDrag={dragHuntLocation}
          onHuntSelect={(id) => {
            setPanel('');
            setHuntSurface(null);
            setSelected(null);
            setHuntSelectedId(id);
          }}
          onHuntPlace={huntPlacingPersonId ? placeHuntRosterPerson : changeHuntLocation}
          measuring={measuring}
          onCloseMeasure={() => setMeasuring(false)}
          searchResult={officialSelection}
          onClearSearch={() => setOfficialSelection(null)}
          entries={visible}
          base={base}
          boundaryVisible={boundaryVisible}
          drawing={drawing}
          drawingColor={mapColor(drawing || 'area', props.color)}
          drawingWidth={mapWidth(drawing || 'area', props.stroke_width)}
          drawType={drawType}
          editGeometry={editGeometry}
          onGeometry={setGeometry}
          onSelect={(id) => {
            if (huntActive.current) return;
            const e = entries.find((x) => x.id === id);
            if (e) {
              setOfficialSelection(null);
              setSelected(e);
              setPanel('detail');
            }
          }}
          onReady={() => setReady(true)}
          onError={show}
        />
        <header className="topbar">
          <button
            type="button"
            className="brand"
            aria-label="Ava või sulge jahipiirkonna info"
            aria-expanded={overviewOpen}
            onClick={() => {
              setPanel('');
              setHuntSurface(null);
              setOverviewOpen((v) => !v);
              setOverviewCollapsed(false);
            }}
          >
            <img className="brand-logo" src={clubLogo} width={42} height={46} alt="" />
            <div>
              <strong>Pärnjõe</strong>
              <span>Jahikaart</span>
            </div>
          </button>
          <div className="topactions">
            {member ? (
              <button className="account club-menu-trigger" type="button" aria-label="Menüü" onClick={() => setPanel('menu')}>
                <Menu size={22} aria-hidden="true" />
              </button>
            ) : (
              <button className="login" onClick={() => setPanel('login')}>
                <LogIn size={17} />
                <span>Logi sisse</span>
              </button>
            )}
          </div>
        </header>
        {overviewOpen && (
          <aside className={`overview${overviewCollapsed ? ' overview-collapsed' : ''}`}>
            <button
              type="button"
              className="overview-collapse"
              aria-expanded={!overviewCollapsed}
              aria-label={overviewCollapsed ? 'Laienda infopaneeli' : 'Ahenda infopaneel'}
              onClick={() => setOverviewCollapsed((v) => !v)}
            >
              {overviewCollapsed ? 'Näita infot' : 'Peida info'} <ChevronRight size={15} />
            </button>
            <button
              type="button"
              className="overview-close"
              aria-label="Sulge jahipiirkonna info"
              onClick={() => setOverviewOpen(false)}
            >
              <X size={18} />
            </button>
            <div className="eyebrow">
              <span className="orange-line" /> AMETLIK JAHIPIIRKOND
            </div>
            <h1>
              Pärnjõe
              <br />
              jahipiirkond
            </h1>
            <p>Metsatukad, sihid ja seltsi tähelepanekud.</p>
            <button
              className="territory"
              onClick={() => {
                setOfficialSelection(null);
                map.current?.fit();
              }}
            >
              <MapPinned size={21} />
              <span>
                <strong>Pärnjõe jahiala</strong>
                <small>JAH1000125 · ligikaudu 8 676 ha</small>
              </span>
              <ChevronRight size={18} />
            </button>
            <div className="stats">
              <div>
                <strong>
                  {member
                    ? entries.filter((e) => ['area', 'line', 'place'].includes(e.kind) && allowed.includes(e.kind))
                        .length
                    : '—'}
                </strong>
                <span>{member ? 'Nimega kohta' : 'Kohad · liikmetele'}</span>
              </div>
              <div>
                <strong>{member ? visible.filter((e) => ['observation', 'sign'].includes(e.kind)).length : '—'}</strong>
                <span>{member ? 'Vaatlust ja jälge' : 'Vaatlused · liikmetele'}</span>
              </div>
            </div>
            {!member && (
              <div className="signin-note">
                <ShieldCheck size={18} />
                <span>
                  {db
                    ? 'Seltsi andmed avanevad pärast sisselogimist.'
                    : 'Ametlik kaart on avatud. Seltsi sisselogimine ootab andmebaasi ühendamist.'}
                </span>
              </div>
            )}
            <button className="subtle" onClick={() => setPanel('info')}>
              Kaardi info ja allikad <Info size={15} />
            </button>
          </aside>
        )}
        <div className="basemap basemap-cycle">
          <button
            type="button"
            className="basemap-cycle-button"
            aria-label={`Aluskaart: ${base === 'kaart' ? 'Kaart' : base === 'foto' ? 'Ortofoto' : 'Hübriid'}. Vajuta kaardi vahetamiseks.`}
            title={`Aluskaart: ${base === 'kaart' ? 'Kaart' : base === 'foto' ? 'Ortofoto' : 'Hübriid'}`}
            onClick={() =>
              setBase((current) => (current === 'kaart' ? 'foto' : current === 'foto' ? 'hybriid' : 'kaart'))
            }
          >
            <svg className="basemap-layer-svg" viewBox="0 0 48 48" aria-hidden="true" fill="none">
              <path d="M24 6 42 21 24 35 6 21 24 6Z" fill="currentColor" />
              <path
                d="M7 29 24 42 41 29"
                stroke="currentColor"
                strokeWidth="5"
                strokeLinecap="square"
                strokeLinejoin="miter"
              />
            </svg>
            <span className="tool-caption">
              {base === 'kaart' ? 'Kaart' : base === 'foto' ? 'Ortofoto' : 'Hübriid'}
            </span>
          </button>
        </div>
        {!drawing && !measuring && !huntMode && (
          <>
            <div className="phone-map-rail" role="group" aria-label="Kaardi nupud">
              <button type="button" onClick={()=>setPanel('layers')} aria-label="Kaardi sisu" title="Kaardi sisu"><Layers size={20}/></button>
              <button type="button" onClick={toggleLocalFollow} aria-label="Jälgi mind" title="Jälgi mind" aria-pressed={localFollow.active}><LocateFixed size={20}/></button>
            </div>
            {localFollow.active&&(
              <aside className="phone-gps-status" aria-label="Asukoha jälgimise olek">
                <strong>{localFixFresh?'Jälgin sind':localFollow.fix?'Asukoht aegunud':'Ootan GPS-i'}</strong>
                <span>{localFixFresh&&localFollow.fix ? 'Täpsus ±'+Math.round(localFollow.fix.accuracy)+' m · ' : ''}Asukohta ei jagata</span>
              </aside>
            )}
            {mapWindEnabled&&<div className="phone-forecast"><MapWindSlider forecast={mapWind} id="phone-wind-slider"/></div>}
            <nav className="phone-map-dock" aria-label="Kaardi kiirtoimingud">
              <button type="button" onClick={()=>setPanel('tools')}><SlidersHorizontal size={19}/> Tööriistad</button>
              {(member||onCodeEntry)&&<button type="button" className="phone-primary" onClick={()=>setPanel('hunt-menu')}><CalendarDays size={19}/> Jaht</button>}
            </nav>
          </>
        )}
        {!huntMode && offlinePosition && (
          <button type="button" className="offline-position-open" onClick={restoreOwnOfflinePosition}>
            Ava minu salvestatud jahikoht · K{offlinePosition.number}
          </button>
        )}
        {huntMode && (
          <div className="hunt-statusbar">
            <span className={`connection-dot ${isOnline ? 'is-online' : 'is-offline'}`} />
            <strong>{huntTitle}</strong>
            <span>{offlineField ? 'Salvestatud vaade' : isOnline ? 'Võrgus' : 'Võrguta'}</span>
          </div>
        )}
        {huntMode && (
          <button
            type="button"
            className={`hunt-gps-toggle${huntGpsActive ? ' is-active' : ''}`}
            aria-label={huntGpsActive ? 'Ava GPS ja minu jahikoht' : 'Käivita GPS ja ava minu jahikoht'}
            aria-expanded={huntSurface === 'position'}
            title="GPS ja minu jahikoht"
            onClick={openHuntGps}
          >
            <LocateFixed size={22} />
            <span>GPS</span>
          </button>
        )}
        {huntMode && huntSurface === 'position' && (
          <section className="hunt-sheet" aria-label="Minu jahikoht">
            <header>
              <div>
                <small>MINU JAHIKOHT</small>
                <strong>{myHuntPosition ? 'K' + myHuntPosition.number : 'Koht määramata'}</strong>
                {myHuntPosition?.confirmed_at && (
                  <small className="hunt-confirmed">
                    Kinnitatud · {Math.round(myHuntPosition.confirmation_distance_m || 0)} m punktist
                  </small>
                )}
              </div>
              <button
                type="button"
                className="iconbtn"
                aria-label="Sulge minu jahikoht"
                onClick={() => setHuntSurface(null)}
              >
                <X />
              </button>
            </header>
            {!myHuntPosition ? (
              <>
                <p>Sinu kontole pole selles ajus kohta määratud.</p>
                {activeHunt?.allow_self_selection && huntPositionList.some((p) => !p.assigned_participant_id) && (
                  <button type="button" className="primary" disabled={busy} onClick={() => void claimFreePosition()}>
                    Vali vaba positsioon
                  </button>
                )}
                <small>Kui valik pole lubatud, palu jahijuhil koht määrata.</small>
              </>
            ) : myHuntNavigation ? (
              <>
                <div className="hunt-navigation-value">
                  <strong>{Math.round(myHuntNavigation.meters)} m</strong>
                  <span>{Math.round(myHuntNavigation.bearing)}° põhjast</span>
                </div>
                <div className="hunt-compass-row">
                  <div
                    className="hunt-direction"
                    role="img"
                    aria-label={'Jahikoha suund ' + Math.round(myHuntNavigation.bearing) + ' kraadi'}
                  >
                    <span>N</span>
                    <svg
                      viewBox="0 0 80 80"
                      style={{
                        transform: 'rotate(' + relativeBearing(myHuntNavigation.bearing, deviceHeading) + 'deg)',
                      }}
                      aria-hidden="true"
                    >
                      <path d="M40 7 L52 53 L40 45 L28 53 Z" />
                      <circle cx="40" cy="40" r="5" />
                    </svg>
                  </div>
                  <div>
                    <strong>{deviceHeading === null ? 'Suund kaardi põhja suhtes' : 'Suund telefoni suhtes'}</strong>
                    <p>
                      {deviceHeading === null
                        ? 'Käivita kompass, et nool arvestaks telefoni suunda.'
                        : 'Pööra telefoni, kuni nool osutab üles.'}
                    </p>
                    <button type="button" onClick={() => void toggleHuntCompass()}>
                      {compassEnabled ? 'Peata kompass' : 'Käivita kompass'}
                    </button>
                  </div>
                </div>
                <p className="hunt-meta">
                  GPS täpsus ±{Math.round(huntGpsFix!.accuracy)}{' m · '}
                  {new Date(huntGpsFix!.at).toLocaleTimeString('et-EE')}
                </p>
              </>
            ) : (
              <p>Käivita GPS, et näha kaugust ja suunda.</p>
            )}
            <PersonalNavigation
              userId={fieldUserId}
              destination={myHuntPosition?.location?.coordinates as [number, number] | undefined}
              fix={huntGpsFix}
              gpsReady={freshGps}
              heading={deviceHeading}
              now={gpsNow}
              startGps={() => {
                if (!huntGpsActive) toggleHuntGps();
              }}
              showOnMap={(coords) => map.current?.showParking(coords)}
            />
            <div className="hunt-sheet-actions">
              <button type="button" aria-pressed={huntFollow} onClick={toggleHuntFollow}>
                <LocateFixed size={16}/> {huntFollow?'Peata kaardi jälgimine':'Jälgi mind kaardil'}
              </button>
              <button type="button" className="primary" onClick={toggleHuntGps}>
                {huntGpsActive ? 'Peata GPS' : 'Käivita GPS'}
              </button>
              {huntGpsFix && (
                <button type="button" onClick={() => map.current?.locate(huntGpsFix.coords, huntGpsFix.accuracy)}>
                  Näita kaardil
                </button>
              )}
              {myHuntPosition && huntGpsFix && (
                <button
                  type="button"
                  disabled={busy || !confirmGps || !isOnline || !huntId}
                  onClick={() => void confirmMyPosition()}
                >
                  Kinnita minu asukoht
                </button>
              )}
              {freshGps && huntGpsFix && activeHunt?.status === 'active' && (
                <button type="button" aria-pressed={huntSharing} onClick={() => void toggleLocationSharing()}>
                  {huntSharing ? 'Lõpeta asukoha jagamine' : shareWithGuests ? 'Jaga osalejatele ja külalistele' : 'Jaga asukohta jahiseltsiga'}
                </button>
              )}
            </div>
            {activeHunt?.status==='active'&&freshGps&&!huntSharing&&(
              <label className="checkrow">
                <input type="checkbox" checked={shareWithGuests} onChange={event=>setShareWithGuests(event.target.checked)}/>
                <span>Jaga ka selle jahi koodiga külalistele</span>
              </label>
            )}
            {activeHunt?.status==='active'&&huntSharing&&shareWithGuests&&<p className="muted">Asukohta näevad ka selle jahi koodiga külalised.</p>}
            {!huntGpsActive && <p role="status">GPS on peatatud.</p>}
            {huntGpsActive && !freshGps && (
              <p role="status" className="field-error">
                GPS-asukoht puudub või on aegunud. Ootan uut mõõtmist.
              </p>
            )}
            {freshGps && !confirmGps && <p role="status">GPS on asukoha kinnitamiseks liiga ebatäpne (üle ±50 m).</p>}
            {compassMessage && <p role="status">{compassMessage}</p>}
            {huntGpsError && (
              <p role="alert" className="field-error">
                {huntGpsError}
              </p>
            )}
            {offlineField && (
              <p role="status">
                See on salvestatud jahikoht, mitte jahi hetkeolukord. Teiste osalejate asukohti ei kuvata.
              </p>
            )}
            <small className="safety-note">GPS võib eksida. Ära kasuta seda laskesuuna ohutuse hindamiseks.</small>
          </section>
        )}

        {huntFollow&&huntMode&&(
          <button type="button" className="hunt-follow-status" onClick={()=>setHuntFollow(false)} aria-label="Peata kaardi jälgimine">
            {freshGps?'Jälgin sind':huntGpsFix?'Asukoht aegunud':'Ootan GPS-i'}
          </button>
        )}
        {huntMode && (
          <div className="hunt-sync-status" role="status">
            {offlineField
              ? 'Salvestatud jahikoht · ei uuene'
              : syncState === 'synced'
                ? 'Sünkroonitud'
                : syncState === 'connecting'
                  ? 'Ühendan…'
                  : syncState === 'offline'
                    ? 'Võrguühendus puudub'
                    : 'Sünkroonimise tõrge'}
            {!offlineField && lastSyncAt ? ` · viimane edukas ${new Date(lastSyncAt).toLocaleTimeString('et-EE')}` : ''}
          </div>
        )}
        {huntMode && huntSurface === 'more' && (
          <section className="hunt-sheet" aria-label="Jahirežiimi seaded">
            <header>
              <div>
                <small>JAHIREŽIIM</small>
                <strong>Seaded</strong>
              </div>
              <button type="button" className="iconbtn" aria-label="Sulge seaded" onClick={() => setHuntSurface(null)}>
                <X />
              </button>
            </header>
            <div className="hunt-more-grid">
              <button type="button" aria-pressed={huntDistanceOn} onClick={() => setHuntDistanceOn((v) => !v)}>
                <Ruler /> Vahemaad {huntDistanceOn ? 'sees' : 'väljas'}
              </button>
              <button
                type="button"
                onClick={() =>
                  setBase((current) => (current === 'kaart' ? 'foto' : current === 'foto' ? 'hybriid' : 'kaart'))
                }
              >
                <Layers /> Aluskaart: {base === 'kaart' ? 'kaart' : base === 'foto' ? 'foto' : 'hübriid'}
              </button>
            </div>
            {member && (
              <button className="menurow" type="button" onClick={() => setPanel('hunt')}>
                <MapPinned /><span>Jahi planeerimine</span><ChevronRight />
              </button>
            )}
            <div className="offline-card">
              <button type="button" disabled={!myHuntPosition || offlineField} onClick={saveOwnOfflinePosition}>
                Salvesta minu jahikoht 12 tunniks
              </button>
              <p>
                Salvestatakse ainult sinu määratud koht sellesse seadmesse. Teiste inimeste asukohti ei salvestata.
                Väljalogimine kustutab koopia.
              </p>
              {offlinePosition && (
                <>
                  <small>Jahikoht salvestatud {new Date(offlinePosition.savedAt).toLocaleString('et-EE')}</small>
                  <button type="button" onClick={forgetOfflinePosition}>
                    Kustuta salvestatud jahikoht
                  </button>
                </>
              )}
              <button
                type="button"
                disabled={!isOnline}
                onClick={() => {
                  const scope = new URL(import.meta.env.BASE_URL, location.href);
                  navigator.serviceWorker?.controller?.postMessage({
                    type: 'CACHE_APP_SHELL',
                    urls: [
                      scope.href,
                      new URL('data/boundary.geojson', scope).href,
                      new URL('data/wmts.xml', scope).href,
                      ...performance.getEntriesByType('resource').map((entry) => entry.name),
                    ],
                  });
                }}
              >
                Kontrolli rakenduse võrguvaba valmisolekut
              </button>
              <strong>
                <span className={`connection-dot ${isOnline ? 'is-online' : 'is-offline'}`} /> Võrguvaba kaart
              </strong>
              <p role="status" aria-live="polite">
                {offlineReady ? 'Rakendus: valmis.' : 'Rakendus: ettevalmistamisel.'} {offlineMapSummary}
              </p>
              {offlinePackage && (
                <small>Alla laaditud {new Date(offlinePackage.preparedAt).toLocaleString('et-EE')}</small>
              )}
              {offlineShellError && (
                <p role="alert" className="field-error">
                  {offlineShellError}
                </p>
              )}
              {offlineProgress && offlineProgress.failed > 0 && (
                <p role="alert" className="field-error">
                  {offlineProgress.failed} kaardipaani allalaadimine ebaõnnestus.
                </p>
              )}
              {!isOnline && (
                <p className="muted">Võrguta režiimis ei uuene jahiga seotud info. Kaart võib olla aegunud.</p>
              )}
              <button type="button" disabled={!isOnline || !!offlineProgress} onClick={downloadOfflineHunt}>
                Laadi selle jahi ala alla
              </button>
              <button
                type="button"
                onClick={() => navigator.serviceWorker?.controller?.postMessage({ type: 'OFFLINE_MAP_STATUS' })}
              >
                Uuenda olekut
              </button>
              <button
                type="button"
                disabled={!offlineTiles}
                onClick={() => navigator.serviceWorker?.controller?.postMessage({ type: 'CLEAR_OFFLINE_MAP' })}
              >
                Kustuta võrguvaba kaart
              </button>
            </div>
            <button type="button" className="danger full" onClick={() => void activateHunt()}>
              Lõpeta jahirežiim
            </button>
          </section>
        )}
        {huntMode &&
          huntSelectedId &&
          (() => {
            const position = huntPositionList.find((p) => p.id === huntSelectedId);
            if (!position) return null;
            const person = huntPeopleList.find((p) => p.id === position.assigned_participant_id);
            return (
              <div
                style={{
                  position: 'absolute',
                  left: 16,
                  right: 16,
                  bottom: 135,
                  zIndex: 30,
                  maxWidth: 420,
                  margin: '0 auto',
                  padding: 16,
                  background: '#fff',
                  borderRadius: 16,
                  boxShadow: '0 5px 25px #0004',
                  color: '#153b30',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>
                    {person?.display_name || 'Vaba positsioon'} · K{position.number}
                  </strong>
                  <button type="button" onClick={() => setHuntSelectedId(null)} aria-label="Sulge jahimehe paneel">
                    ✕
                  </button>
                </div>
                {huntEditable ? (
                  <>
                    <label style={{ display: 'block', marginTop: 12 }}>
                      Jahimees
                      <select
                        style={{ display: 'block', width: '100%', marginTop: 6 }}
                        value={position.assigned_participant_id || ''}
                        disabled={busy}
                        onChange={(e) => void changeHuntAssignment(position.id, e.target.value)}
                      >
                        <option value="">Vabasta positsioon</option>
                        {huntPeopleList.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.display_name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      disabled={busy}
                      style={{ marginTop: 10 }}
                      onClick={() => {
                        setHuntMovingId(position.id);
                        setHuntSelectedId(null);
                        show('Puuduta kaardil uut asukohta.');
                      }}
                    >
                      Muuda asukohta kaardil
                    </button>
                  </>
                ) : (
                  <p>Muudatusi saab teha jahijuht või administraator.</p>
                )}
              </div>
            );
          })()}
        {huntMode && (huntMovingId || huntPlacingPersonId) && (
          <div
            style={{
              position: 'absolute',
              left: 16,
              right: 16,
              bottom: 135,
              zIndex: 30,
              maxWidth: 420,
              margin: '0 auto',
              padding: 12,
              background: '#fff',
              borderRadius: 12,
              color: '#153b30',
            }}
          >
            <strong>Puuduta kaardil uut asukohta</strong>
            <button
              type="button"
              style={{ marginLeft: 12 }}
              onClick={() => {
                setHuntMovingId(null);
                setHuntPlacingPersonId(null);
              }}
            >
              Tühista
            </button>
          </div>
        )}
        <nav className="hunt-mode-switch" aria-label="Kaarditööriistad">
          {(member || huntMode) && (
            <button
              type="button"
              className="hunt-round-button"
              aria-pressed={huntMode}
              aria-label={huntMode ? 'Välju jahirežiimist' : 'Lülita jahirežiim sisse'}
              title={huntMode ? 'Välju jahirežiimist' : 'Jahirežiim'}
              disabled={huntLoading}
              onClick={activateHunt}
            >
              <svg
                className="hunt-antlers"
                viewBox="0 0 48 48"
                fill="none"
                stroke="currentColor"
                strokeWidth="3.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M24 39V23M24 25C17 23 12 19 10 13M24 25C31 23 36 19 38 13M10 13L5 7M10 13L11 5M14 18L6 17M38 13L43 7M38 13L37 5M34 18L42 17M24 39L19 43M24 39L29 43" />
              </svg>
              <span className="tool-caption">{huntMode ? 'Jaht sees' : 'Jaht'}</span>
            </button>
          )}
          {!huntMode && member && member.role !== 'viewer' && (
            <button
              type="button"
              className="hunt-round-button"
              aria-label="Näita minu asukohta kaardil"
              title="Asukoht"
              disabled={locating}
              onClick={() => locate()}
            >
              {locating ? <LoaderCircle className="spin" /> : <LocateFixed />}
              <span className="tool-caption">Asukoht</span>
            </button>
          )}
          {!huntMode && (
            <button
              type="button"
              className="hunt-round-button"
              aria-label="Ilmateade"
              title="Ilmateade"
              onClick={() => {
                setOverviewOpen(false);
                setPanel('weather');
              }}
            >
              <CloudSun />
              <span className="tool-caption">Ilm</span>
            </button>
          )}
          {!huntMode && (
            <button
              type="button"
              className="hunt-round-button"
              aria-label="Tuulesuund"
              title="Tuulesuund ja tunniprognoos"
              aria-pressed={mapWindEnabled}
              onClick={() => setMapWindEnabled((value) => !value)}
            >
              <Wind />
              <span className="tool-caption">Tuulesuund</span>
            </button>
          )}
          {huntMode && (
            <>
              <button
                type="button"
                className="hunt-round-button"
                aria-label="Jahimeestevahelised vahemaad"
                title="Jahimeestevahelised vahemaad"
                aria-pressed={huntDistanceOn}
                onClick={() => setHuntDistanceOn((value) => !value)}
              >
                <Ruler />
                <span className="tool-caption">Vahemaad</span>
              </button>
              <div className="hunt-wind-control">
                <button
                  type="button"
                  className="hunt-round-button"
                  aria-label="Tuulekiht"
                  title="Tuulekiht"
                  aria-pressed={windEnabled}
                  onClick={() => {
                    setHuntSurface(null);
                    setWindEnabled((value) => !value);
                  }}
                >
                  <Wind />
                  <span className="tool-caption">Tuul</span>
                </button>
                {windEnabled && (
                  <span
                    className="hunt-wind-speed"
                    role="status"
                    aria-label={
                      huntWindError ||
                      (!isOnline
                        ? 'Tuuleandmeid ei saa võrguühenduseta uuendada.'
                        : windIsCurrent(huntWind, gpsNow)
                          ? 'Tuule kiirus ' + huntWind!.speed.toFixed(1) + ' meetrit sekundis'
                          : huntWindLoading
                            ? 'Laadin tuuleandmeid'
                            : 'Tuuleandmed puuduvad')
                    }
                    title={
                      huntWindError ||
                      'Pärnjõe · Open-Meteo · 10 m tuul' +
                        (huntWind ? ' · ' + huntWind.time.replace('T', ' ') : '') +
                        ' · Metsas võib tegelik tuul erineda.'
                    }
                  >
                    {isOnline && !huntWindError && windIsCurrent(huntWind, gpsNow)
                      ? huntWind!.speed.toFixed(1) + ' m/s'
                      : huntWindLoading
                        ? '…'
                        : '—'}
                  </span>
                )}
              </div>
              <button
                type="button"
                className="hunt-round-button"
                aria-label="Jahirežiimi seaded"
                title="Jahirežiimi seaded"
                aria-expanded={huntSurface === 'more'}
                onClick={() => {
                  setPanel('');
                  setMeasuring(false);
                  setHuntSurface((current) => (current === 'more' ? null : 'more'));
                  navigator.serviceWorker?.controller?.postMessage({ type: 'OFFLINE_MAP_STATUS' });
                }}
              >
                <Settings />
                <span className="tool-caption">Seaded</span>
              </button>
            </>
          )}
        </nav>
        {huntMode && huntSurface === 'participants' && (
          <section className="hunt-sheet hunt-participants-sheet" aria-label="Jahis osalejad">
            <header>
              <div>
                <small>JAHIREŽIIM</small>
                <strong>Selle jahi osalejad</strong>
              </div>
              <button
                type="button"
                className="iconbtn"
                aria-label="Sulge osalejate nimekiri"
                onClick={() => {
                  setHuntSurface(null);
                }}
              >
                <X />
              </button>
            </header>
            <p className="hunt-roster-summary">
              Aktiivseid {huntPeopleList.length}{' · Paigutatud '}
              {
                huntPeopleList.filter((person) =>
                  huntPositionList.some((pos) => pos.assigned_participant_id === person.id),
                ).length
              }{' · Paigutamata '}
              {
                huntPeopleList.filter(
                  (person) => !huntPositionList.some((pos) => pos.assigned_participant_id === person.id),
                ).length
              }
            </p>
            <div className="hunt-role-stats">
              {(
                [
                  { role: 'hunter', label: 'Kütid' },
                  { role: 'driver', label: 'Ajajad' },
                  { role: 'dog_driver', label: 'Koeramehed' },
                ] as const
              ).map((group) => {
                const members = huntPeopleList.filter(
                  (p) => p.role === group.role || (group.role === 'hunter' && p.role === 'leader'),
                );
                const placed = members.filter((p) =>
                  huntPositionList.some((pos) => pos.assigned_participant_id === p.id),
                ).length;
                return (
                  <div className="hunt-role-stat" key={group.role}>
                    <strong>{group.label}</strong>
                    <span className="hunt-role-fraction">
                      {placed}
                      <small>/{members.length}</small>
                    </span>
                    <small>paigutatud</small>
                  </div>
                );
              })}
            </div>
            <div className="hunt-roster-list">
              {huntChoicesList.map((person) => {
                const participant = matchingHuntParticipant(person);
                const placed =
                  participant && huntPositionList.some((p) => p.assigned_participant_id === participant.id);
                return (
                  <label key={person.user_id} className="hunt-roster-row">
                    <input
                      type="checkbox"
                      checked={!!participant}
                      disabled={!huntEditable || busy}
                      onChange={(e) => void toggleHuntRosterPerson(person, e.target.checked)}
                    />
                    <span>
                      {person.display_name}
                      {participant && (
                        <small className={placed ? 'hunt-roster-placed' : 'hunt-roster-unplaced'}>
                          {placed ? '✓ Kaardile paigutatud' : 'Ootab paigutamist'}
                        </small>
                      )}
                    </span>
                    <select
                      className="hunt-role-select"
                      aria-label={person.display_name + ' roll jahil'}
                      value={
                        participant?.role === 'driver'
                          ? 'driver'
                          : participant?.role === 'dog_driver'
                            ? 'dog_driver'
                            : 'hunter'
                      }
                      disabled={!huntEditable || busy || !participant}
                      onChange={(e) => {
                        if (participant)
                          void changeHuntParticipantRole(
                            participant.id,
                            e.target.value as 'hunter' | 'driver' | 'dog_driver',
                          );
                      }}
                    >
                      <option value="hunter">Kütt</option>
                      <option value="driver">Ajaja</option>
                      <option value="dog_driver">Koeramees</option>
                    </select>
                    {participant && !placed && huntEditable && (
                      <button
                        type="button"
                        className="hunt-place-button"
                        disabled={busy}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setHuntMovingId(null);
                          setHuntPlacingPersonId(participant.id);
                          setHuntSurface(null);
                        }}
                      >
                        Paiguta
                      </button>
                    )}
                  </label>
                );
              })}
            </div>
            {!huntEditable && <small>Osalejaid saab muuta jahijuht või administraator.</small>}
          </section>
        )}
        {!ready && (
          <div className="loading">
            <LoaderCircle className="spin" /> Laadin ametlikku jahiala…
          </div>
        )}
        {gps && (
          <div className="gpsstatus">
            <Navigation size={16} />
            <div>
              <strong>{geoStatus}</strong>
              <small>
                Täpsus ±{Math.round(gps.accuracy)} m{nearest ? ' · ' + nearest : ''}
              </small>
            </div>
            <button className="iconbtn" aria-label="Peida asukohainfo" onClick={() => setGps(null)}>
              <X size={16} />
            </button>
          </div>
        )}
        {!drawing && !measuring && !huntMode && (
          <MapActionDock
            forecastControl={mapWindEnabled ? <MapWindSlider forecast={mapWind} /> : undefined}
            canAdd={Boolean(member && member.role !== 'viewer')}
            locating={locating}
            filtersActive={Boolean(member && (filters.species || filters.freshness || filters.period !== '30'))}
            onSearch={() => {
              setQuery('');
              setSearchMode(member ? 'club' : 'official');
              setPanel('search');
            }}
            onContent={() => setPanel('layers')}
            onAdd={() => setPanel('add')}
            onLocate={() => locate()}
            onMeasure={() => {
              setPanel('');
              setOverviewOpen(false);
              setOfficialSelection(null);
              setSelected(null);
              setMeasuring(true);
            }}
          />
        )}
        {huntMode && (
          <HuntActionDock
            active={huntSurface}
            positionLabel={myHuntPosition ? 'K' + myHuntPosition.number : 'Minu koht'}
            distanceLabel={myHuntNavigation ? Math.round(myHuntNavigation.meters) + ' m' : undefined}
            onParticipants={() => void openHuntRoster()}
            onPosition={() => setHuntSurface((current) => (current === 'position' ? null : 'position'))}
            measuring={measuring}
            onMeasure={() => {
              setPanel('');
              setHuntSurface(null);
              setHuntMovingId(null);
              setHuntPlacingPersonId(null);
              setHuntSelectedId(null);
              setOverviewOpen(false);
              setMeasuring((value) => !value);
            }}
          />
        )}
        {drawing && !panel && (
          <div className="drawbar">
            <div>
              <strong>
                {editing
                  ? 'Muuda asukohta'
                  : drawing === 'area'
                    ? 'Märgi metsatuka piir'
                    : drawType === 'LineString'
                      ? 'Joonista siht või jäljerida'
                      : 'Vali asukoht kaardil'}
              </strong>
              <small>
                {geometry
                  ? 'Asukoht märgitud. Saad jätkata andmetega.'
                  : 'Puuduta kaarti, et lisada ' + (drawType === 'Point' ? 'punkt.' : 'tippe.')}
              </small>
            </div>
            {drawing === 'sign' && !editing && (
              <select
                aria-label="Jälje kuju"
                value={drawType}
                onChange={(e) => {
                  setDrawType(e.target.value as any);
                  setGeometry(null);
                }}
              >
                <option value="Point">Punkt</option>
                <option value="LineString">Joon</option>
              </select>
            )}
            <div className="drawbuttons">
              {drawType === 'Point' && (
                <button onClick={() => locate(true)} disabled={locating}>
                  <LocateFixed size={18} /> GPS
                </button>
              )}
              {drawType !== 'Point' && !editing && (
                <>
                  <button onClick={() => map.current?.undo()} aria-label="Võta viimane punkt tagasi">
                    <RotateCcw size={18} />
                  </button>
                  <button onClick={() => map.current?.finish()}>Lõpeta</button>
                </>
              )}
              <button onClick={cancel}>Tühista</button>
              <button className="primary" disabled={!geometry} onClick={() => setPanel('editor')}>
                Edasi <ChevronRight size={17} />
              </button>
            </div>
          </div>
        )}
        <footer className="attribution">
          <a href="https://geoportaal.maaruum.ee/avaandmete-litsents" target="_blank" rel="noreferrer">
            {base === 'kaart' ? 'Aluskaart' : 'Ortofoto'}: Maa- ja Ruumiamet
          </a>
          <span> · teenuse väljavõte {new Date().toLocaleDateString('et-EE')}</span>
          <br />
          <a
            href="https://metadata.geoportaal.ee/geonetwork/srv/api/records/608db693-7eb4-40f0-a1c5-c54e3f109790"
            target="_blank"
            rel="noreferrer"
          >
            Piir: EELIS, Keskkonnaagentuur · CC BY 4.0 · 13.09.2026
          </a>
        </footer>
        {toast && (
          <div role="status" className="toast">
            <Info size={18} />
            <span>{toast}</span>
            <button onClick={() => setToast('')} aria-label="Sulge teade">
              <X size={17} />
            </button>
          </div>
        )}
        {panel === 'login' && (
          <Modal title="Seltsi kaardile sisenemine" onClose={() => setPanel('')}>
            <div className="introicon">
              <Lock />
            </div>
            <p>Konto on jahijuhtidel ja adminidel. Jahil osalejad sisenevad jahijuhilt saadud jahikoodiga.</p>
            {onCodeEntry && (
              <button type="button" className="subtle" onClick={onCodeEntry}>
                Mul on jahikood · sisesta kood
              </button>
            )}
            {!db ? (
              <div className="notice">
                Sisselogimine ei ole veel ühendatud. Praegu saad uurida ametlikku jahiala, vahetada aluskaarti ja
                vaadata oma asukohta. Seltsi andmete salvestamine avaneb pärast andmebaasi seadistamist.
              </div>
            ) : (
              <>
                <div className="search-modes" role="group" aria-label="Sisselogimise viis">
                  <button
                    aria-pressed={loginMethod === 'password'}
                    disabled={busy}
                    onClick={() => {
                      setLoginMethod('password');
                      setOtpSent(false);
                      setOtp('');
                    }}
                  >
                    Parooliga
                  </button>
                  <button
                    aria-pressed={loginMethod === 'email'}
                    disabled={busy}
                    onClick={() => setLoginMethod('email')}
                  >
                    E-kirjaga
                  </button>
                </div>
                {loginMethod === 'password' ? (
                  <PasswordLogin
                    auth={db.auth}
                    email={email}
                    setEmail={setEmail}
                    onEmailLogin={() => {
                      setOtpSent(false);
                      setOtp('');
                      setLoginMethod('email');
                    }}
                    onSuccess={() => {
                      setOtpSent(false);
                      setOtp('');
                    }}
                  />
                ) : (
                  <>
                    <p className="muted">
                      Pärast sisenemist saad määrata uue parooli: Minu konto → Määra või muuda parool.
                    </p>
                    <form onSubmit={login}>
                      <Field label="E-posti aadress">
                        <input
                          type="email"
                          autoComplete="email"
                          required
                          value={email}
                          disabled={otpSent}
                          onChange={(e) => setEmail(e.target.value)}
                        />
                      </Field>
                      {otpSent && (
                        <p className="notice">
                          Kui kirjas on sisselogimislink, ava see samas brauseris. Kui kirjas on kood, sisesta see
                          allpool.
                        </p>
                      )}
                      {otpSent && (
                        <Field label="E-postile saadetud kood">
                          <input
                            autoFocus
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            required
                            value={otp}
                            onChange={(e) => setOtp(e.target.value)}
                          />
                        </Field>
                      )}
                      <button className="primary full" disabled={busy}>
                        {busy ? <LoaderCircle className="spin" /> : otpSent ? 'Logi sisse' : 'Saada sisselogimiskiri'}
                      </button>
                      {otpSent && (
                        <button
                          type="button"
                          className="subtle"
                          onClick={() => {
                            setOtpSent(false);
                            setOtp('');
                          }}
                        >
                          Muuda aadressi või saada uus kood
                        </button>
                      )}
                    </form>
                  </>
                )}
              </>
            )}
          </Modal>
        )}
        {panel === 'hunt-menu' && (
          <Modal title="Jaht" onClose={()=>setPanel('')} className="phone-tool-sheet">
            {onCodeEntry&&<button type="button" className="menurow" onClick={()=>{stopFollowing();onCodeEntry();}}><Lock/><span>Sisesta jahikood</span><ChevronRight size={17}/></button>}
            {member&&<button type="button" className="menurow" disabled={huntLoading} onClick={()=>{setPanel('');void activateHunt();}}><CalendarDays/><span>Ava jahivaade</span><ChevronRight size={17}/></button>}
          </Modal>
        )}
        {panel === 'tools' && (
          <Modal title="Tööriistad" onClose={()=>setPanel('')} className="phone-tool-sheet">
            <button type="button" className="menurow" onClick={()=>{setQuery('');setSearchMode(member?'club':'official');setPanel('search');}}><Search/><span>Otsi kaardilt</span><ChevronRight size={17}/></button>
            <button type="button" className="menurow" onClick={()=>{setOverviewOpen(false);setPanel('weather');}}><CloudSun/><span>Ilm</span><ChevronRight size={17}/></button>
            <button type="button" className="menurow" aria-pressed={mapWindEnabled} onClick={()=>{setMapWindEnabled(v=>!v);setPanel('');}}><Wind/><span>{mapWindEnabled?'Peida tuulesuund':'Tuulesuund'}</span><ChevronRight size={17}/></button>
            <button type="button" className="menurow" onClick={()=>{setPanel('');setOverviewOpen(false);setOfficialSelection(null);setSelected(null);setMeasuring(true);}}><Ruler/><span>Mõõda</span><ChevronRight size={17}/></button>
            {member&&member.role!=='viewer'&&<button type="button" className="menurow" onClick={()=>setPanel('add')}><Plus/><span>Lisa kaardile</span><ChevronRight size={17}/></button>}
          </Modal>
        )}
        {panel === 'layers' && (
          <Modal title="Kaardi sisu" onClose={() => setPanel('')}>
            <Field label="Aluskaart">
              <select value={base} onChange={event=>setBase(event.target.value)}>
                <option value="hybriid">Hübriid</option><option value="foto">Ortofoto</option><option value="kaart">Kaart</option>
              </select>
            </Field>
            <p className="muted">Vali kihid ja täpsusta kaardil näidatavaid vaatlusi.</p>
            <label className="checkrow">
              <MapPinned />
              <span>Ametlik jahipiirkonna piir</span>
              <input type="checkbox" checked={boundaryVisible} onChange={(e) => setBoundaryVisible(e.target.checked)} />
            </label>
            {allLayers.map((k) => {
              const Icon = icons[k];
              return (
                <label className="checkrow" key={k}>
                  <Icon />
                  <span>
                    {kinds[k]}
                    {!member && <small>Seltsi liikmetele</small>}
                    {member && !allowed.includes(k) && <small>Admini poolt peidetud</small>}
                  </span>
                  <input
                    type="checkbox"
                    disabled={!member || !allowed.includes(k)}
                    checked={!!member && enabled.includes(k) && allowed.includes(k)}
                    onChange={(e) => setEnabled((x) => (e.target.checked ? [...x, k] : x.filter((y) => y !== k)))}
                  />
                </label>
              );
            })}
            {member && (
              <details
                className="filter-details"
                open={Boolean(filters.species || filters.freshness || filters.period !== '30')}
              >
                <summary>Vaatluste filter</summary>
                <Field label="Loomaliik">
                  <select value={filters.species} onChange={(e) => setFilters({ ...filters, species: e.target.value })}>
                    <option value="">Kõik liigid</option>
                    {[...species, 'Teadmata'].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </Field>
                <div className="row">
                  <label className="pillcheck">
                    <input
                      type="checkbox"
                      checked={filters.observations}
                      onChange={(e) => setFilters({ ...filters, observations: e.target.checked })}
                    />{' Vaatlused'}
                  </label>
                  <label className="pillcheck">
                    <input
                      type="checkbox"
                      checked={filters.signs}
                      onChange={(e) => setFilters({ ...filters, signs: e.target.checked })}
                    />{' Jäljed'}
                  </label>
                </div>
                <Field label="Ajavahemik">
                  <select value={filters.period} onChange={(e) => setFilters({ ...filters, period: e.target.value })}>
                    <option value="1">Viimased 24 tundi</option>
                    <option value="7">Viimased 7 päeva</option>
                    <option value="30">Viimased 30 päeva</option>
                    <option value="all">Kogu aeg</option>
                    <option value="custom">Valin kuupäevad</option>
                  </select>
                </Field>
                {filters.period === 'custom' && (
                  <div className="row">
                    <Field label="Alates">
                      <input
                        type="date"
                        value={filters.from}
                        onChange={(e) => setFilters({ ...filters, from: e.target.value })}
                      />
                    </Field>
                    <Field label="Kuni">
                      <input
                        type="date"
                        min={filters.from}
                        value={filters.to}
                        onChange={(e) => setFilters({ ...filters, to: e.target.value })}
                      />
                    </Field>
                  </div>
                )}
                <Field label="Jälje vanus">
                  <select
                    value={filters.freshness}
                    onChange={(e) => setFilters({ ...filters, freshness: e.target.value })}
                  >
                    <option value="">Kõik</option>
                    {freshness.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </Field>
                <button className="subtle" onClick={() => setFilters(initialFilters)}>
                  Taasta vaikimisi valikud
                </button>
              </details>
            )}
            {member && <MapLegend entries={entries.filter((e) => allowed.includes(e.kind))} />}
            {member && (
              <button
                className="menurow"
                onClick={() => {
                  downloadGarminGpx(entries.filter((e) => allowed.includes(e.kind)));
                  show('Garmini GPX-fail on valmis. Ava see iPhone’is Garmin Explore rakendusega.');
                }}
              >
                <Download />
                <span>Ekspordi Garminisse · GPX</span>
              </button>
            )}
          </Modal>
        )}
        {panel === 'add' && (
          <Modal title="Lisa kaardile" onClose={() => setPanel('')}>
            <p className="muted">Vali, mida lisad. Seejärel märgid asukoha kaardil ja lisad andmed.</p>
            {(
              [
                'observation',
                'sign',
                ...(['owner', 'admin'].includes(member?.role || '') ? ['place', 'line', 'area'] : []),
              ] as Kind[]
            ).map((k) => {
              const Icon = icons[k];
              return (
                <button className="menurow" key={k} onClick={() => start(k)}>
                  <span className={'kindicon ' + k}>
                    <Icon />
                  </span>
                  <span>
                    <strong>
                      {
                        {
                          observation: 'Loomavaatlus',
                          sign: 'Jälg või ulukimärk',
                          place: 'Oluline koht',
                          line: 'Siht või muu joon',
                          area: 'Metsatukk või ala',
                        }[k]
                      }
                    </strong>
                    <small>
                      {
                        {
                          observation: 'Nähtud loomad ja nende tegevus',
                          sign: 'Jäljed, rada või muu leid',
                          place: 'Torn, tiik, veekogu, parkimine või kogunemiskoht',
                          line: 'Siht, metsatee või kraav',
                          area: 'Nimega metsaala kaardil',
                        }[k]
                      }
                    </small>
                  </span>
                  <ChevronRight />
                </button>
              );
            })}
          </Modal>
        )}
        {panel === 'search' && (
          <Modal title="Otsi kaardilt" onClose={() => setPanel('')}>
            {member && (
              <div className="search-modes" role="group" aria-label="Otsingu allikas">
                <button aria-pressed={searchMode === 'club'} onClick={() => setSearchMode('club')}>
                  Seltsi kaardilt
                </button>
                <button aria-pressed={searchMode === 'official'} onClick={() => setSearchMode('official')}>
                  Aluskaardilt
                </button>
              </div>
            )}
            <div className="searchinput">
              <Search size={20} />
              <input
                type="search"
                aria-label="Otsitav nimi"
                autoFocus
                maxLength={150}
                placeholder={
                  searchMode === 'official' ? 'Kohanimi, jõgi või tee…' : 'Nimi, kohalik nimi või loomaliik…'
                }
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            {searchMode === 'official' ? (
              <OfficialSearch
                query={query}
                onSelect={(place) => {
                  setSelected(null);
                  setOfficialSelection(place);
                  setPanel('');
                }}
              />
            ) : (
              <>
                {results.length === 0 ? (
                  <div className="empty">
                    <Trees />
                    <strong>
                      {entries.length ? 'Ühtegi vastet ei leitud' : 'Esimesed kohanimed ootavad lisamist'}
                    </strong>
                    <p>
                      {['owner', 'admin'].includes(member?.role || '')
                        ? 'Lisa kaardile tuttavad metsatukad, sihid ja olulised kohad.'
                        : 'Admin saab kaardile kohanimed lisada.'}
                    </p>
                  </div>
                ) : (
                  results.slice(0, 100).map((e) => {
                    const Icon = icons[e.kind];
                    return (
                      <button
                        className="menurow"
                        key={e.id}
                        onClick={() => {
                          setOfficialSelection(null);
                          map.current?.focus(e);
                          setSelected(e);
                          setPanel('detail');
                        }}
                      >
                        <Icon />
                        <span>
                          <strong>{label(e)}</strong>
                          <small>
                            {kinds[e.kind]}
                            {e.properties.alias ? ' · ' + e.properties.alias : ''}
                          </small>
                        </span>
                        <ChevronRight />
                      </button>
                    );
                  })
                )}
              </>
            )}
          </Modal>
        )}
        {panel === 'editor' && drawing && (
          <Modal
            title={
              editing
                ? 'Muuda kirjet'
                : {
                    area: 'Uus metsatukk',
                    line: 'Uus siht või joon',
                    place: 'Uus koht',
                    observation: 'Uus loomavaatlus',
                    sign: 'Uus jälg või ulukimärk',
                  }[drawing]
            }
            onClose={() => setPanel('')}
          >
            <form onSubmit={submit}>
              <button className="location-selected" type="button" onClick={() => setPanel('')}>
                <MapPin size={20} />
                <span>Asukoht märgitud · muuda kaardil</span>
                <Pencil size={16} />
              </button>
              {geometry?.type === 'Point' &&
                map.current?.boundaryCheck(geometry.coordinates) === 'Väljaspool jahiala' && (
                  <p className="notice">Asukoht on väljaspool jahiala. Vaatluse või jälje salvestamine on lubatud.</p>
                )}
              {['area', 'line', 'place'].includes(drawing) ? (
                <>
                  <Field label="Nimi *">
                    <input
                      autoFocus
                      required
                      maxLength={150}
                      value={props.name || ''}
                      onChange={(e) => setProps({ ...props, name: e.target.value })}
                    />
                  </Field>
                  {(drawing === 'area' || drawing === 'line') && (
                    <ObjectColorPicker
                      value={mapColor(drawing, props.color)}
                      onChange={(color) => setProps((current) => ({ ...current, color }))}
                    />
                  )}
                  {(drawing === 'area' || drawing === 'line') && (
                    <ObjectWidthPicker
                      value={mapWidth(drawing, props.stroke_width)}
                      color={mapColor(drawing, props.color)}
                      onChange={(stroke_width) => setProps((current) => ({ ...current, stroke_width }))}
                    />
                  )}
                  <Field label="Alternatiivne või kohalik nimi">
                    <input
                      maxLength={200}
                      value={props.alias || ''}
                      onChange={(e) => setProps({ ...props, alias: e.target.value })}
                    />
                  </Field>
                  {drawing !== 'area' && (
                    <Field label="Tüüp">
                      <select value={props.type} onChange={(e) => setProps({ ...props, type: e.target.value })}>
                        {(drawing === 'line' ? ['Siht', 'Metsatee', 'Kraav', 'Muu'] : placeTypes).map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                    </Field>
                  )}
                  {drawing === 'place' && (
                    <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                      <img
                        src={symbolUrl(props.type)}
                        width={placeSymbolSize(props.type)}
                        height={placeSymbolSize(props.type)}
                        alt=""
                      />
                      <span>{props.type === 'Maja' ? 'Maja / talukoht' : props.type}</span>
                    </div>
                  )}
                  <Field label="Kirjeldus">
                    <textarea
                      maxLength={3000}
                      value={props.description || ''}
                      onChange={(e) => setProps({ ...props, description: e.target.value })}
                    />
                  </Field>
                </>
              ) : (
                <>
                  <Field label="Loomaliik *">
                    <select
                      required
                      value={props.species || ''}
                      onChange={(e) => setProps({ ...props, species: e.target.value })}
                    >
                      <option value="">Vali liik</option>
                      {(drawing === 'sign' ? ['Teadmata', ...species] : species).map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </Field>
                  <div className="quick">
                    <button type="button" onClick={() => setProps({ ...props, species: 'Põder' })}>
                      Põder
                    </button>
                    <button type="button" onClick={() => setProps({ ...props, species: 'Metssiga' })}>
                      Metssiga
                    </button>
                    <button type="button" onClick={() => setProps({ ...props, species: 'Metskits' })}>
                      Metskits
                    </button>
                  </div>
                  {props.species === 'Muu' && (
                    <Field label="Liigi täpsustus *">
                      <input
                        required
                        maxLength={100}
                        value={props.other_species || ''}
                        onChange={(e) => setProps({ ...props, other_species: e.target.value })}
                      />
                    </Field>
                  )}
                  {drawing === 'observation' && (
                    <Field label="Loomade arv *">
                      <input
                        type="number"
                        inputMode="numeric"
                        min="1"
                        max="100000"
                        required
                        value={props.count ?? 1}
                        onChange={(e) => setProps({ ...props, count: Number(e.target.value) })}
                      />
                    </Field>
                  )}
                  <Field label="Kuupäev ja kellaaeg (Eesti aeg) *">
                    <input
                      type="datetime-local"
                      required
                      value={props.time}
                      onChange={(e) => setProps({ ...props, time: e.target.value })}
                    />
                  </Field>
                  {drawing === 'sign' ? (
                    <>
                      <Field label="Ulukimärgi tüüp">
                        <select
                          value={props.sign_type}
                          onChange={(e) => setProps({ ...props, sign_type: e.target.value })}
                        >
                          {signs.map((s) => (
                            <option key={s}>{s}</option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Hinnatud vanus leidmise ajal">
                        <select
                          value={props.freshness}
                          onChange={(e) => setProps({ ...props, freshness: e.target.value })}
                        >
                          {freshness.map((s) => (
                            <option key={s}>{s}</option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Liikumissuund, kui teada">
                        <select
                          value={props.direction ?? ''}
                          onChange={(e) =>
                            setProps({ ...props, direction: e.target.value === '' ? null : Number(e.target.value) })
                          }
                        >
                          <option value="">Teadmata</option>
                          {['Põhi', 'Kirre', 'Ida', 'Kagu', 'Lõuna', 'Edel', 'Lääs', 'Loe'].map((s, i) => (
                            <option key={s} value={i * 45}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </Field>
                    </>
                  ) : (
                    <>
                      <div className="row">
                        <Field label="Sugu">
                          <select
                            value={props.sex || 'Teadmata'}
                            onChange={(e) => setProps({ ...props, sex: e.target.value })}
                          >
                            {['Teadmata', 'Isane', 'Emane', 'Segarühm'].map((s) => (
                              <option key={s}>{s}</option>
                            ))}
                          </select>
                        </Field>
                        <Field label="Vanuseklass">
                          <select
                            value={props.age || 'Teadmata'}
                            onChange={(e) => setProps({ ...props, age: e.target.value })}
                          >
                            {['Teadmata', 'Noorloom', 'Täiskasvanud', 'Segarühm'].map((s) => (
                              <option key={s}>{s}</option>
                            ))}
                          </select>
                        </Field>
                      </div>
                      <Field label="Tegevus / käitumine">
                        <input
                          maxLength={300}
                          value={props.behavior || ''}
                          placeholder="Näiteks toitus, liikus, puhkas"
                          onChange={(e) => setProps({ ...props, behavior: e.target.value })}
                        />
                      </Field>
                    </>
                  )}
                  <Field label="Märkmed">
                    <textarea
                      maxLength={3000}
                      value={props.notes || ''}
                      onChange={(e) => setProps({ ...props, notes: e.target.value })}
                    />
                  </Field>
                  <Field label="Foto (valikuline)">
                    <input type="file" accept="image/*" onChange={(e) => setPhoto(e.target.files?.[0] || null)} />
                  </Field>
                </>
              )}
              <div className="formfooter">
                <button type="button" onClick={() => setPanel('')}>
                  <ArrowLeft size={17} /> Kaardile
                </button>
                <button className="primary" disabled={busy || !geometry}>
                  {busy ? <LoaderCircle className="spin" /> : <Check size={18} />} Salvestan
                </button>
              </div>
            </form>
          </Modal>
        )}
        {!huntMode && panel === 'detail' && selected && (
          <Modal
            title={label(selected)}
            onClose={() => {
              setPanel('');
              setSelected(null);
            }}
          >
            <span className={'tag ' + selected.kind}>{kinds[selected.kind]}</span>
            {['area', 'line'].includes(selected.kind) && (
              <span className="object-color-chip">
                <i style={{ backgroundColor: mapColor(selected.kind, selected.properties.color) }} />
                {colorName(mapColor(selected.kind, selected.properties.color))}
              </span>
            )}
            {selected.properties.alias && <p className="alias">Ka tuntud kui: {selected.properties.alias}</p>}
            <dl>
              {Object.entries(selected.properties)
                .filter(
                  ([k, v]) =>
                    v != null &&
                    v !== '' &&
                    [
                      'type',
                      'count',
                      'observed_at',
                      'sex',
                      'age',
                      'behavior',
                      'notes',
                      'description',
                      'sign_type',
                      'freshness',
                      'direction',
                      'observer',
                      'other_species',
                      'outside',
                    ].includes(k),
                )
                .map(([k, v]) => (
                  <div key={k}>
                    <dt>
                      {
                        (
                          {
                            type: 'Tüüp',
                            count: 'Loomade arv',
                            observed_at: 'Sündmuse aeg',
                            sex: 'Sugu',
                            age: 'Vanuseklass',
                            behavior: 'Tegevus',
                            notes: 'Märkmed',
                            description: 'Kirjeldus',
                            sign_type: 'Ulukimärk',
                            freshness: 'Vanus leidmise ajal',
                            direction: 'Suund',
                            observer: 'Vaatleja',
                            other_species: 'Liigi täpsustus',
                            outside: 'Väljaspool jahiala',
                          } as any
                        )[k]
                      }
                    </dt>
                    <dd>
                      {k === 'observed_at'
                        ? new Date(v).toLocaleString('et-EE', { timeZone: 'Europe/Tallinn' })
                        : k === 'outside'
                          ? v
                            ? 'Jah'
                            : 'Ei'
                          : k === 'direction'
                            ? v + '°'
                            : String(v)}
                    </dd>
                  </div>
                ))}
            </dl>
            {photoUrls.length > 0 && (
              <div className="photos">
                {photoUrls.map((u) => (
                  <a key={u} href={u} target="_blank" rel="noreferrer">
                    <img src={u} alt="Vaatluse või ulukimärgi foto" />
                  </a>
                ))}
              </div>
            )}
            <p className="metadata">
              Lisaja: {selected.creator_name || selected.properties.observer || 'Seltsi liige'}
              <br />
              Lisatud {new Date(selected.created_at).toLocaleString('et-EE', { timeZone: 'Europe/Tallinn' })}
              <br />
              Muudetud {new Date(selected.updated_at).toLocaleString('et-EE', { timeZone: 'Europe/Tallinn' })}
            </p>
            {canEdit(selected, member, uid) && (
              <div className="row">
                <button onClick={() => start(selected.kind, selected)}>
                  <Pencil size={17} /> Muuda
                </button>
                <button className="danger" onClick={() => setPanel('delete')}>
                  <Trash2 size={17} /> Kustuta
                </button>
              </div>
            )}
          </Modal>
        )}
        {panel === 'delete' && selected && (
          <Modal title="Kustutan selle kirje?" onClose={() => setPanel('detail')}>
            <p>
              <strong>{label(selected)}</strong> eemaldatakse kaardilt. Admin saab selle 30 päeva jooksul prügikastist
              taastada.
            </p>
            <div className="row">
              <button onClick={() => setPanel('detail')}>Jätan alles</button>
              <button
                className="danger"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await removeEntry(selected);
                    setPanel('');
                    setSelected(null);
                    await refresh();
                    show('Kirje viidi prügikasti.');
                  } catch (e) {
                    show(errorMessage(e));
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Kustutan
              </button>
            </div>
          </Modal>
        )}
        {panel === 'hunt' && member && (
          <Modal title="Jahi planeerimine" onClose={() => setPanel('')}>
            <HuntPlanner entries={visible} clubRole={member.role} onExit={() => setPanel('')} />
          </Modal>
        )}
        {panel === 'weather' && (
          <Modal title="Ilmateade" onClose={() => setPanel('')}>
            <WeatherPanel />
          </Modal>
        )}
        {panel === 'password' && member && db && (
          <Modal title="Määra või muuda parool" onClose={() => setPanel('account')}>
            <PasswordSettings
              auth={db.auth}
              email={member.email}
              onSuccess={() => {
                setPanel('account');
                show('Parool salvestatud. Edaspidi saad sisse logida e-posti aadressi ja parooliga.');
              }}
            />
          </Modal>
        )}
        {panel === 'menu' && member && (
          <Modal title="Menüü" onClose={() => setPanel('')}>
            {canManageClub && <>
              <button className="menurow" type="button" onClick={() => void openClubMembers()}>
                <Users /><span><strong>Seltsi liikmed</strong><small>Nimekiri ja liikmete ligipääs</small></span><ChevronRight />
              </button>
              <button className="menurow" type="button" onClick={() => setPanel('map-admin')}>
                <Layers /><span><strong>Kaardi haldus</strong><small>Kihid, eksport, prügikast ja ajalugu</small></span><ChevronRight />
              </button>
            </>}
            <button className="menurow" type="button" onClick={() => setPanel('account')}>
              <UserRound /><span><strong>Minu konto</strong><small>Kasutajanimi, parool ja väljalogimine</small></span><ChevronRight />
            </button>
          </Modal>
        )}
        {panel === 'account' && member && (
          <Modal title="Minu konto" onClose={() => setPanel('menu')}>
            <h3>{member.display_name}</h3>
            <p className="muted">
              {member.email} · {{ owner: 'Omanik', admin: 'Admin', member: 'Liige', viewer: 'Vaataja' }[member.role]}
            </p>
            <UsernameSettings
              initial={member.username || ''}
              userId={uid}
              onSaved={(username) => setMember((current) => (current ? { ...current, username } : null))}
            />
            <button className="menurow" onClick={() => setPanel('password')}>
              <Lock />
              <span>Määra või muuda parool</span>
              <ChevronRight />
            </button>
            <button
              className="menurow"
              onClick={async () => {
                await db?.auth.signOut();
                setPanel('');
                setMember(null);
                setEntries([]);
                setSelected(null);
                setPhotoUrls([]);
                cancel();
              }}
            >
              <LogOut />
              <span>Logi välja</span>
            </button>
          </Modal>
        )}
        {panel === 'members' && member && canManageClub && (
          <Modal title="Seltsi liikmed" onClose={() => setPanel('menu')}>
            <ClubMembers members={members} roster={clubRoster} onSaveCategory={members.some(p => p.hunt_category !== undefined) ? saveClubCategory : undefined} actor={member} uid={uid} busy={busy} onUpdate={updateMember}
              onSaveDetails={saveMemberDetails} onRenameRoster={renameClubRosterEntry} onRemoveRoster={removeClubRosterEntry} onBack={() => setPanel('menu')} />
          </Modal>
        )}
        {panel === 'map-admin' && canManageClub && (
          <Modal title="Kaardi haldus" onClose={() => setPanel('menu')}>
            <details className="club-card">
              <summary>Vaatajate kaardikihid</summary>
              <p className="muted">
                Ametlik piir ja aluskaardid on alati kättesaadavad. Need valikud kehtivad kõigile vaataja rolliga
                kasutajatele.
              </p>
              {allLayers.map((k) => (
                <label className="checkrow" key={k}>
                  <span>{kinds[k]}</span>
                  <input type="checkbox" checked={viewerLayers.includes(k)} onChange={() => toggleViewer(k)} />
                </label>
              ))}
            </details>
            <button className="menurow" onClick={exportData} disabled={busy}>
              <Download />
              <span>Ekspordi seltsi andmed · GeoJSON</span>
            </button>
            <button
              className="menurow"
              onClick={async () => {
                try {
                  setTrash((await loadEntries(true)).filter((e) => e.deleted_at));
                  setPanel('trash');
                } catch (e) {
                  show(errorMessage(e));
                }
              }}
            >
              <Trash2 />
              <span>Prügikast</span>
              <ChevronRight />
            </button>
            <button
              className="menurow"
              onClick={async () => {
                if (!db) return;
                const { data, error } = await db
                  .from('audit_events')
                  .select('*')
                  .order('occurred_at', { ascending: false })
                  .limit(100);
                if (error) show(errorMessage(error));
                else {
                  setAudit(data || []);
                  setPanel('audit');
                }
              }}
            >
              <ShieldCheck />
              <span>Muudatuste ajalugu</span>
              <ChevronRight />
            </button>
          </Modal>
        )}
        {panel === 'trash' && canManageClub && (
          <Modal title="Prügikast" onClose={() => setPanel('map-admin')}>
            {!trash.length ? (
              <p className="empty">Prügikast on tühi.</p>
            ) : (
              trash.map((e) => (
                <div className="memberrow" key={e.id}>
                  <span>{label(e)}</span>
                  <button
                    onClick={async () => {
                      try {
                        await removeEntry(e, true);
                        setTrash((t) => t.filter((x) => x.id !== e.id));
                        await refresh();
                        show('Kirje taastatud.');
                      } catch (x) {
                        show(errorMessage(x));
                      }
                    }}
                  >
                    <RotateCcw size={17} /> Taasta
                  </button>
                </div>
              ))
            )}
          </Modal>
        )}
        {panel === 'audit' && canManageClub && (
          <Modal title="Viimased muudatused" onClose={() => setPanel('map-admin')}>
            {audit.length ? (
              audit.map((e) => (
                <div className="auditrow" key={e.id}>
                  <strong>
                    {e.action} · {e.kind}
                  </strong>
                  <small>
                    {e.actor_name} · {new Date(e.occurred_at).toLocaleString('et-EE', { timeZone: 'Europe/Tallinn' })}
                  </small>
                </div>
              ))
            ) : (
              <p>Muudatusi veel ei ole.</p>
            )}
          </Modal>
        )}
        {panel === 'info' && (
          <Modal title="Kaardi info" onClose={() => setPanel('')}>
            <div className="introicon">
              <MapPinned />
            </div>
            <h3>Pärnjõe jahipiirkond</h3>
            <p>
              EELIS-kood <strong>JAH1000125</strong>. Ametlik polügoon pärineb EELIS-e WFS-teenusest, väljavõte
              13.09.2026. Arvutatud pindala on ligikaudu 8 676 ha.
            </p>
            <p>
              GPS-i täpsus sõltub telefonist ja oludest. Kaardi piir ei näita eraldi maaomanike kokkuleppeid ega kõiki
              jahipidamise piiranguid.
            </p>
            <p>
              Kohanimed, vaatlused ja jäljed on Pärnjõe jahiseltsi enda andmed. Neid näevad ainult lubatud kasutajad.
            </p>
            <div className="linklist">
              <a target="_blank" rel="noreferrer" href="https://xgis.maaamet.ee/xgis2/page/app/jahikaart">
                Ametlik Jahikaart ↗
              </a>
              <a target="_blank" rel="noreferrer" href="https://creativecommons.org/licenses/by/4.0/">
                EELIS · CC BY 4.0 ↗
              </a>
              <a target="_blank" rel="noreferrer" href="https://geoportaal.maaruum.ee/avaandmete-litsents">
                Maa- ja Ruumiameti avaandmete litsents ↗
              </a>
            </div>
          </Modal>
        )}
      </main>
    </ToastContext.Provider>
  );
}
/** Avaleht on jahikoodi sisestamine. Kontoga kasutaja ja koodiga külaline ei jaga seanssi ega õigusi. */
