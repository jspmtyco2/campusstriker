import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Loader2, MapPin, Search, X } from 'lucide-react';
import {
  fetchPlacesByDistrict,
  getDistrictsByStateName,
  INDIA_STATES,
  lookupByPincode,
  searchPlacesByName,
  type IndiaPlaceSuggestion,
} from '../lib/indiaLocations';

export interface IndiaLocationValue {
  state: string;
  district: string;
  cityVillage: string;
}

interface IndiaLocationPickerProps {
  value: IndiaLocationValue;
  onChange: (next: IndiaLocationValue) => void;
}

export const IndiaLocationPicker: React.FC<IndiaLocationPickerProps> = ({ value, onChange }) => {
  const stateSelectId = useId();
  const districtSelectId = useId();
  const cityInputId = useId();
  const pinInputId = useId();

  const [pinInput, setPinInput] = useState('');
  const [pinLoading, setPinLoading] = useState(false);
  const [pinStatus, setPinStatus] = useState<string | null>(null);
  const [pinError, setPinError] = useState<string | null>(null);

  const [districtPlaces, setDistrictPlaces] = useState<string[]>([]);
  const [districtPlacesLoading, setDistrictPlacesLoading] = useState(false);

  const [searchSuggestions, setSearchSuggestions] = useState<IndiaPlaceSuggestion[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);

  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const latestSearchRef = useRef(0);

  const districts = useMemo(() => {
    const base = getDistrictsByStateName(value.state);
    if (value.district && !base.includes(value.district)) {
      return [value.district, ...base];
    }
    return base;
  }, [value.state, value.district]);

  const hasAnyValue = Boolean(value.state || value.district || value.cityVillage || pinInput);

  // Close suggestions dropdown on outside click
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Load India Post cities/villages whenever State + District changes
  useEffect(() => {
    let active = true;
    if (!value.state || !value.district) {
      setDistrictPlaces([]);
      return;
    }
    const load = async () => {
      setDistrictPlacesLoading(true);
      const places = await fetchPlacesByDistrict(value.state, value.district);
      if (active) {
        setDistrictPlaces(places);
        setDistrictPlacesLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [value.state, value.district]);

  // Live village/city search as user types (3+ characters)
  useEffect(() => {
    const query = value.cityVillage.trim();
    if (!showDropdown || query.length < 3) {
      setSearchSuggestions([]);
      setSearchLoading(false);
      return;
    }

    const reqId = ++latestSearchRef.current;
    const timer = window.setTimeout(async () => {
      setSearchLoading(true);
      const results = await searchPlacesByName(query, value.state, value.district);
      if (latestSearchRef.current === reqId) {
        setSearchSuggestions(results);
        setSearchLoading(false);
      }
    }, 350);

    return () => window.clearTimeout(timer);
  }, [value.cityVillage, value.state, value.district, showDropdown]);

  const handleStateChange = (nextState: string) => {
    setPinStatus(null);
    setPinError(null);
    onChange({
      state: nextState,
      district: '',
      cityVillage: '',
    });
  };

  const handleDistrictChange = (nextDistrict: string) => {
    setPinStatus(null);
    setPinError(null);
    onChange({
      state: value.state,
      district: nextDistrict,
      cityVillage: '',
    });
  };

  const handlePinChange = async (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 6);
    setPinInput(digits);
    setPinError(null);
    setPinStatus(null);

    if (digits.length === 6) {
      setPinLoading(true);
      const result = await lookupByPincode(digits);
      setPinLoading(false);
      if (!result) {
        setPinError('No location found for this 6-digit PIN code. You can select manually below.');
        return;
      }
      setDistrictPlaces(result.places);
      setPinStatus(
        `Found ${result.places.length} village${result.places.length === 1 ? '' : 's'} / area${
          result.places.length === 1 ? '' : 's'
        } in ${result.district}, ${result.state}.`
      );
      onChange({
        state: result.state,
        district: result.district,
        cityVillage: result.places.length === 1 ? result.places[0] : value.cityVillage,
      });
    }
  };

  const handleSelectSuggestion = (item: IndiaPlaceSuggestion) => {
    onChange({
      state: item.state || value.state,
      district: item.district || value.district,
      cityVillage: item.name,
    });
    if (item.pincode && !pinInput) {
      setPinInput(item.pincode);
    }
    setShowDropdown(false);
  };

  const handleClear = () => {
    setPinInput('');
    setPinStatus(null);
    setPinError(null);
    setDistrictPlaces([]);
    setSearchSuggestions([]);
    setShowDropdown(false);
    onChange({ state: '', district: '', cityVillage: '' });
  };

  // Combine district places matching current text for instant local filtering
  const filteredDistrictPlaces = useMemo(() => {
    const q = value.cityVillage.trim().toLowerCase();
    if (!q) return districtPlaces.slice(0, 40);
    return districtPlaces.filter((p) => p.toLowerCase().includes(q)).slice(0, 40);
  }, [districtPlaces, value.cityVillage]);

  return (
    <div className="pt-4 border-t border-[#E3E7E4] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MapPin className="w-4 h-4 text-[#0E5A3B] shrink-0" />
          <div>
            <p className="text-xs font-semibold text-[#111C18]">
              India Location <span className="font-normal text-[#52605A]">(Optional)</span>
            </p>
            <p className="text-[11px] text-[#52605A]">
              All 28 States, 8 UTs, districts &amp; cities/villages across India. Leave blank if you
              prefer.
            </p>
          </div>
        </div>

        {hasAnyValue && (
          <button
            type="button"
            onClick={handleClear}
            className="text-xs font-medium text-[#52605A] hover:text-[#B42318] inline-flex items-center gap-1 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
            Clear Location
          </button>
        )}
      </div>

      {/* Optional PIN Code Quick Fill */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
        <div className="sm:col-span-4">
          <label
            htmlFor={pinInputId}
            className="block text-xs font-medium text-[#52605A] mb-1"
          >
            PIN Code Quick-Fill (Optional)
          </label>
          <div className="relative">
            <input
              id={pinInputId}
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={pinInput}
              onChange={(e) => void handlePinChange(e.target.value)}
              placeholder="Enter 6-digit PIN"
              className="w-full min-h-[44px] pl-3 pr-9 py-2 text-sm font-mono tabular-nums bg-white border border-[#D4DCD7] rounded-xl focus:outline-none focus:border-[#0E5A3B]"
            />
            {pinLoading && (
              <Loader2 className="w-4 h-4 text-[#0E5A3B] animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
            )}
          </div>
        </div>
        <div className="sm:col-span-8 sm:pt-6">
          {pinError ? (
            <p className="text-xs text-[#B42318]">{pinError}</p>
          ) : pinStatus ? (
            <p className="text-xs text-[#0E5A3B] font-medium">{pinStatus}</p>
          ) : (
            <p className="text-xs text-[#52605A] leading-relaxed">
              Enter a 6-digit Indian PIN code to auto-select State &amp; District and load every
              village/town in that area, or pick manually below.
            </p>
          )}
        </div>
      </div>

      {/* State -> District -> City / Village */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div>
          <label
            htmlFor={stateSelectId}
            className="block text-xs font-medium text-[#52605A] mb-1"
          >
            State / Union Territory
          </label>
          <select
            id={stateSelectId}
            value={value.state}
            onChange={(e) => handleStateChange(e.target.value)}
            className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-[#D4DCD7] rounded-xl focus:outline-none focus:border-[#0E5A3B]"
          >
            <option value="">Select State / UT (Optional)</option>
            {INDIA_STATES.map((st) => (
              <option key={st.code} value={st.name}>
                {st.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor={districtSelectId}
            className="block text-xs font-medium text-[#52605A] mb-1"
          >
            District
          </label>
          <select
            id={districtSelectId}
            value={value.district}
            disabled={!value.state}
            onChange={(e) => handleDistrictChange(e.target.value)}
            className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-[#D4DCD7] rounded-xl focus:outline-none focus:border-[#0E5A3B] disabled:bg-[#F1F4F2] disabled:text-[#7A8781]"
          >
            <option value="">
              {value.state ? 'Select District (Optional)' : 'Select State first'}
            </option>
            {districts.map((dist) => (
              <option key={dist} value={dist}>
                {dist}
              </option>
            ))}
          </select>
        </div>

        <div className="relative sm:col-span-2 lg:col-span-1" ref={dropdownRef}>
          <label
            htmlFor={cityInputId}
            className="block text-xs font-medium text-[#52605A] mb-1"
          >
            City / Village / Town
          </label>
          <div className="relative">
            <Search className="w-4 h-4 text-[#7A8781] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id={cityInputId}
              type="text"
              maxLength={80}
              value={value.cityVillage}
              onFocus={() => setShowDropdown(true)}
              onChange={(e) => {
                onChange({ ...value, cityVillage: e.target.value });
                setShowDropdown(true);
              }}
              placeholder={
                value.district ? 'Search or type city / village' : 'Type city or village name'
              }
              autoComplete="off"
              className="w-full min-h-[44px] pl-9 pr-9 py-2 text-sm bg-white border border-[#D4DCD7] rounded-xl focus:outline-none focus:border-[#0E5A3B]"
            />
            {(searchLoading || districtPlacesLoading) && (
              <Loader2 className="w-4 h-4 text-[#0E5A3B] animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
            )}
          </div>

          {showDropdown &&
            (searchSuggestions.length > 0 || filteredDistrictPlaces.length > 0) && (
              <div className="absolute z-30 left-0 right-0 mt-1.5 bg-white border border-[#D4DCD7] rounded-xl shadow-lg max-h-60 overflow-y-auto py-1">
                {searchSuggestions.length > 0 ? (
                  <>
                    <p className="px-3 py-1.5 text-[11px] font-medium text-[#52605A] border-b border-[#F1F4F2]">
                      Matching Cities &amp; Villages
                    </p>
                    {searchSuggestions.map((item) => (
                      <button
                        key={`${item.name}-${item.district}-${item.pincode}`}
                        type="button"
                        onClick={() => handleSelectSuggestion(item)}
                        className="w-full text-left px-3 py-2 text-xs hover:bg-[#F1F4F2] transition-colors flex items-center justify-between gap-2"
                      >
                        <span className="font-medium text-[#111C18] truncate">{item.name}</span>
                        <span className="text-[11px] text-[#52605A] shrink-0">
                          {item.district}
                          {item.pincode ? ` · ${item.pincode}` : ''}
                        </span>
                      </button>
                    ))}
                  </>
                ) : (
                  <>
                    <p className="px-3 py-1.5 text-[11px] font-medium text-[#52605A] border-b border-[#F1F4F2]">
                      {pinInput.length === 6
                        ? `Villages / Areas for PIN ${pinInput}`
                        : `Cities & Areas in ${value.district}`}
                    </p>
                    {filteredDistrictPlaces.map((placeName) => (
                      <button
                        key={placeName}
                        type="button"
                        onClick={() => {
                          onChange({ ...value, cityVillage: placeName });
                          setShowDropdown(false);
                        }}
                        className="w-full text-left px-3 py-2 text-xs font-medium text-[#111C18] hover:bg-[#F1F4F2] transition-colors"
                      >
                        {placeName}
                      </button>
                    ))}
                  </>
                )}
              </div>
            )}
        </div>
      </div>

      {/* Selected summary */}
      {(value.state || value.district || value.cityVillage) && (
        <p className="text-xs text-[#0E5A3B] font-medium">
          Selected Location:{' '}
          {[value.cityVillage, value.district, value.state].filter(Boolean).join(', ')}
        </p>
      )}
    </div>
  );
};
