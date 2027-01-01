import React, { useState, useEffect, useRef } from "react";
import { getPatients } from "@/services/api/patientsAPI";
import { getDependants } from "@/services/api/dependantAPI";
import { FaHospitalUser, FaSearch, FaTimes } from "react-icons/fa";

/** Name on the first line, then the ID, or whose dependant it is. */
export const PatientLine = ({ item }) => (
  <span className="block min-w-0">
    <span className="block truncate text-sm font-medium text-base-content">{item.name}</span>
    <span className="block truncate text-sm text-base-content/60">
      {item.type === "dependant"
        ? `${item.badgeLabel} of ${item.principalName || "unknown"}${item.hospitalId ? `, ${item.hospitalId}` : ""}`
        : item.hospitalId}
    </span>
  </span>
);

export const PatientTagSelector = ({ selectedPatient, onSelectPatient, label = "Tag patient" }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const wrapperRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (!query.trim() || !isOpen) {
      setResults([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const timeout = setTimeout(async () => {
      try {
        const [patientsRes, dependantsRes] = await Promise.allSettled([
          getPatients({ search: query.trim(), limit: 6 }),
          getDependants({ search: query.trim(), limit: 6 }),
        ]);

        const patientsList =
          patientsRes.status === "fulfilled" && Array.isArray(patientsRes.value?.data)
            ? patientsRes.value.data.map((p) => {
                const fullName = `${p.firstName || ""} ${p.lastName || ""}`.trim() || "Patient";
                const hospId = p.hospitalId || p.id?.slice(0, 8);
                return {
                  id: p.id,
                  type: "patient",
                  name: fullName,
                  hospitalId: hospId,
                  tag: `${fullName} (${hospId})`,
                  badgeLabel: "Patient",
                  detail: `Hospital ID: ${hospId}`,
                };
              })
            : [];

        const rawDeps =
          dependantsRes.status === "fulfilled"
            ? Array.isArray(dependantsRes.value?.data?.data)
              ? dependantsRes.value.data.data
              : Array.isArray(dependantsRes.value?.data)
              ? dependantsRes.value.data
              : []
            : [];

        const dependantsList = rawDeps.map((d) => {
          const depName = `${d.firstName || ""} ${d.lastName || ""}`.trim() || "Dependant";
          const principal = d.patient;
          const principalName = principal
            ? `${principal.firstName || ""} ${principal.lastName || ""}`.trim()
            : "";
          const principalHospId = principal?.hospitalId || "";
          const relationship = d.relationshipType || "Dependant";
          return {
            id: d.id,
            type: "dependant",
            name: depName,
            relationship,
            principalName,
            hospitalId: principalHospId,
            tag: `${depName} (DEP: ${relationship} of ${principalName || "Principal"}${principalHospId ? ` - ${principalHospId}` : ""})`,
            badgeLabel: relationship,
            detail: `Principal: ${principalName || "Unknown"} (${principalHospId || "No ID"})`,
          };
        });

        setResults([...patientsList, ...dependantsList]);
      } catch (err) {
        console.error("Failed to search patients and dependants:", err);
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 250);

    return () => clearTimeout(timeout);
  }, [query, isOpen]);

  const handleSelect = (item) => {
    onSelectPatient(item);
    setIsOpen(false);
    setQuery("");
  };

  const handleClear = (e) => {
    e.stopPropagation();
    onSelectPatient(null);
  };

  return (
    <div ref={wrapperRef} className="relative min-w-0">
      {selectedPatient ? (
        <span className="inline-flex max-w-full items-center gap-1.5 rounded-lg bg-primary/10 py-1 pl-2.5 pr-1 text-sm font-medium text-primary">
          <FaHospitalUser className="shrink-0" />
          <span className="truncate">{selectedPatient.tag || selectedPatient.name}</span>
          <button
            type="button"
            onClick={handleClear}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full hover:bg-primary/20"
            aria-label="Remove patient"
          >
            <FaTimes className="text-xs" />
          </button>
        </span>
      ) : (
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          aria-expanded={isOpen}
          className="btn btn-ghost btn-sm font-normal text-base-content/70"
        >
          <FaHospitalUser /> {label}
        </button>
      )}

      {isOpen && (
        <div className="absolute bottom-full left-0 z-30 mb-2 w-80 max-w-[calc(100vw-3rem)] rounded-xl border border-base-300 bg-base-100 p-2 shadow-lg">
          <label className="input input-sm w-full">
            <FaSearch className="text-xs text-base-content/50" />
            <input
              type="search"
              placeholder="Name or hospital ID"
              aria-label="Search patients"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                // This box sits inside the message form, where Enter would send the message
                if (e.key === "Enter") e.preventDefault();
                if (e.key === "Escape") setIsOpen(false);
              }}
              autoFocus
            />
            {loading && <span className="loading loading-spinner loading-xs" />}
          </label>
          <div className="mt-1.5 max-h-56 overflow-y-auto">
            {results.length === 0 ? (
              query.trim() && !loading && (
                <p className="px-2 py-4 text-center text-sm text-base-content/60">No patient found.</p>
              )
            ) : (
              results.map((item) => (
                <button
                  key={`${item.type}-${item.id}`}
                  type="button"
                  onClick={() => handleSelect(item)}
                  className="block w-full rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-base-200"
                >
                  <PatientLine item={item} />
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default PatientTagSelector;
