import React, { useState, useEffect, useRef } from "react";
import chatAPI from "@/services/api/chatAPI";
import { getPatients } from "@/services/api/patientsAPI";
import { getDependants } from "@/services/api/dependantAPI";
import Dialog from "@/components/common/Dialog";
import { PatientLine } from "./PatientTagSelector";
import { FaSearch, FaTimes } from "react-icons/fa";
import { toast } from "react-hot-toast";

const TARGET_ROLE_OPTIONS = [
  { value: "all", label: "All staff" },
  { value: "doctor", label: "Doctors" },
  { value: "nurse", label: "Nurses" },
  { value: "pharmacist", label: "Pharmacy" },
  { value: "front-desk", label: "Front desk" },
  { value: "cashier", label: "Cashier and accounts" },
  { value: "medical-laboratory", label: "Laboratory" },
  { value: "sonographer", label: "Scan" },
  { value: "surgeon", label: "Surgeons" },
  { value: "hmo", label: "HMO" },
  { value: "human-resource", label: "Human resources" },
  { value: "admin", label: "Administration" },
];

export const BroadcastModal = ({ isOpen, onClose, onBroadcastSent }) => {
  const [targetRole, setTargetRole] = useState("all");
  const [isUrgent, setIsUrgent] = useState(false);
  const [content, setContent] = useState("");
  const [patientRefId, setPatientRefId] = useState("");
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [patientSearchQuery, setPatientSearchQuery] = useState("");
  const [patientResults, setPatientResults] = useState([]);
  const [isSearchingPatient, setIsSearchingPatient] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const searchContainerRef = useRef(null);

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Debounced patient and dependant search
  useEffect(() => {
    if (!patientSearchQuery.trim() || selectedPatient) {
      setPatientResults([]);
      setIsSearchingPatient(false);
      return;
    }

    setIsSearchingPatient(true);
    const timeout = setTimeout(async () => {
      try {
        const [patientsRes, dependantsRes] = await Promise.allSettled([
          getPatients({ search: patientSearchQuery.trim(), limit: 6 }),
          getDependants({ search: patientSearchQuery.trim(), limit: 6 }),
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

        setPatientResults([...patientsList, ...dependantsList]);
      } catch (err) {
        console.error("Failed to search patients and dependants for broadcast tag:", err);
        setPatientResults([]);
      } finally {
        setIsSearchingPatient(false);
      }
    }, 250);

    return () => clearTimeout(timeout);
  }, [patientSearchQuery, selectedPatient]);

  // Reset state when closing/opening
  useEffect(() => {
    if (!isOpen) {
      setContent("");
      setPatientRefId("");
      setSelectedPatient(null);
      setPatientSearchQuery("");
      setPatientResults([]);
      setIsDropdownOpen(false);
      setIsUrgent(false);
      setTargetRole("all");
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSelectPatient = (item) => {
    setSelectedPatient(item);
    setPatientRefId(item.tag || item.name);
    setPatientSearchQuery("");
    setIsDropdownOpen(false);
  };

  const handleRemovePatientTag = () => {
    setSelectedPatient(null);
    setPatientRefId("");
    setPatientSearchQuery("");
    setPatientResults([]);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!content.trim()) {
      toast.error("Write the message first");
      return;
    }

    setLoading(true);
    try {
      const finalPatientTag = selectedPatient?.tag || patientRefId.trim() || undefined;

      await chatAPI.sendMessage({
        targetRole,
        content: content.trim(),
        messageType: isUrgent ? "urgent" : "announcement",
        patientRefId: finalPatientTag,
      });

      toast.success(
        targetRole === "all"
          ? "Broadcast sent to all staff"
          : `Broadcast sent to ${TARGET_ROLE_OPTIONS.find((o) => o.value === targetRole)?.label}`
      );

      setContent("");
      setPatientRefId("");
      setSelectedPatient(null);
      setIsUrgent(false);
      onBroadcastSent?.();
      onClose();
    } catch (err) {
      toast.error(err?.response?.data?.message || err?.message || "Could not send the broadcast");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog
      title="New broadcast"
      subtitle="Staff can read it but cannot reply."
      size="lg"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={loading} className="btn btn-ghost btn-sm">
            Cancel
          </button>
          <button
            type="submit"
            form="broadcast-form"
            disabled={loading || !content.trim()}
            className="btn btn-primary btn-sm"
          >
            {loading ? "Sending..." : "Send broadcast"}
          </button>
        </>
      }
    >
      <form id="broadcast-form" onSubmit={handleSubmit} className="space-y-4">
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Send to</span>
          <select value={targetRole} onChange={(e) => setTargetRole(e.target.value)} className="select w-full">
            {TARGET_ROLE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="mb-1 block text-sm font-medium">Message</span>
          <textarea
            rows={4}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            className="textarea w-full"
            required
          />
        </label>

        <div ref={searchContainerRef} className="relative">
          <span className="mb-1 block text-sm font-medium">
            Patient <span className="font-normal text-base-content/60">(optional)</span>
          </span>
          {selectedPatient ? (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-base-300 px-3 py-2">
              <PatientLine item={selectedPatient} />
              <button
                type="button"
                onClick={handleRemovePatientTag}
                className="btn btn-ghost btn-circle btn-sm"
                aria-label="Remove patient"
              >
                <FaTimes />
              </button>
            </div>
          ) : (
            <>
              <label className="input w-full">
                <FaSearch className="text-sm text-base-content/50" />
                <input
                  type="search"
                  placeholder="Search by name or hospital ID"
                  aria-label="Search patients"
                  value={patientSearchQuery}
                  onChange={(e) => {
                    setPatientSearchQuery(e.target.value);
                    setPatientRefId(e.target.value);
                    setIsDropdownOpen(true);
                  }}
                  onFocus={() => {
                    if (patientSearchQuery.trim()) setIsDropdownOpen(true);
                  }}
                />
                {isSearchingPatient && <span className="loading loading-spinner loading-xs" />}
              </label>
              {isDropdownOpen && patientSearchQuery.trim() && (
                <div className="mt-1 max-h-52 overflow-y-auto rounded-xl border border-base-300 p-1.5">
                  {patientResults.length === 0 ? (
                    <p className="px-2 py-3 text-sm text-base-content/60">
                      {isSearchingPatient
                        ? "Searching..."
                        : `No patient found. "${patientSearchQuery}" will be sent as you typed it.`}
                    </p>
                  ) : (
                    patientResults.map((p) => (
                      <button
                        key={`${p.type}-${p.id}`}
                        type="button"
                        onClick={() => handleSelectPatient(p)}
                        className="block w-full rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-base-200"
                      >
                        <PatientLine item={p} />
                      </button>
                    ))
                  )}
                </div>
              )}
            </>
          )}
        </div>

        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-base-300 px-3 py-2.5">
          <input
            type="checkbox"
            checked={isUrgent}
            onChange={(e) => setIsUrgent(e.target.checked)}
            className="checkbox checkbox-warning checkbox-sm"
          />
          <span className="text-sm">Mark as urgent</span>
        </label>
      </form>
    </Dialog>
  );
};

export default BroadcastModal;
