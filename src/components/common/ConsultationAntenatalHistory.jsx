import { pregnancyOf } from '@/utils/presentPregnancy';
import React, { useEffect, useState } from 'react';
import { getConsultations } from '@/services/api/consultationAPI';
import { getAnteNatalRecordByPatientId, unwrapAnteNatalRecords } from '@/services/api/anteNatalAPI';
import { formatNigeriaDate } from '@/utils/formatDateTimeUtils';
import { AntenatalDetailModal, ConsultationDetailModal } from '@/components/modals';

const unwrapResponse = (response) => response?.data?.data ?? response?.data ?? response;

const getId = (value) => {
  if (typeof value === 'string') return value;
  return value?.id || value?._id || '';
};

const ConsultationAntenatalHistory = ({
  patientId,
  patient,
  subject = patient,
  dependantId,
  enabled = true,
}) => {
  const [consultations, setConsultations] = useState([]);
  const [consultationsLoading, setConsultationsLoading] = useState(false);
  const [consultationsError, setConsultationsError] = useState(false);
  const [antenatalRecords, setAntenatalRecords] = useState([]);
  const [antenatalLoading, setAntenatalLoading] = useState(false);
  const [antenatalError, setAntenatalError] = useState(false);
  const [selectedConsultation, setSelectedConsultation] = useState(null);
  const [selectedAntenatal, setSelectedAntenatal] = useState(null);
  const isAntenatalEligible =
    String(subject?.gender || "").toLowerCase() === "female";

  useEffect(() => {
    let active = true;

    if (!enabled || !patientId) {
      setConsultations([]);
      setAntenatalRecords([]);
      setConsultationsLoading(false);
      setAntenatalLoading(false);
      return () => {
        active = false;
      };
    }

    const fetchHistory = async () => {
      setConsultationsLoading(true);
      setAntenatalLoading(true);
      setConsultationsError(false);
      setAntenatalError(false);

      const [consultationsResult, antenatalResult] = await Promise.allSettled([
        getConsultations({ patientId }),
        isAntenatalEligible
          ? getAnteNatalRecordByPatientId(patientId)
          : Promise.resolve([]),
      ]);

      if (!active) return;

      if (consultationsResult.status === 'fulfilled') {
        const payload = unwrapResponse(consultationsResult.value);
        const records = Array.isArray(payload) ? payload : payload?.consultations || [];
        const scopedRecords = records
          .filter((record) => {
            const recordDependantId = getId(record.dependantId || record.dependant);
            return dependantId
              ? recordDependantId === String(dependantId)
              : !recordDependantId;
          })
          .sort((first, second) => new Date(second.createdAt || 0) - new Date(first.createdAt || 0));
        setConsultations(scopedRecords);
      } else {
        console.error('Failed to load consultation history:', consultationsResult.reason);
        setConsultations([]);
        setConsultationsError(true);
      }
      setConsultationsLoading(false);

      if (antenatalResult.status === 'fulfilled') {
        setAntenatalRecords(unwrapAnteNatalRecords(antenatalResult.value, {
          isViewingDependant: Boolean(dependantId),
          dependantId,
        }));
      } else {
        console.error('Failed to load antenatal history:', antenatalResult.reason);
        setAntenatalRecords([]);
        setAntenatalError(true);
      }
      setAntenatalLoading(false);
    };

    fetchHistory();
    return () => {
      active = false;
    };
  }, [dependantId, enabled, isAntenatalEligible, patientId]);

  if (!enabled) return null;

  return (
    <>
      <section className="bg-base-100 rounded-xl shadow-sm border border-base-200 p-5">
        <h2 className="text-lg font-bold text-primary mb-4">Consultations</h2>
        {consultationsLoading ? (
          <div className="flex items-center justify-center py-6 gap-2 text-base-content/60">
            <span className="loading loading-spinner loading-sm" />
            <span className="text-sm">Loading consultations...</span>
          </div>
        ) : consultationsError ? (
          <p className="text-sm text-error">Could not load consultation history.</p>
        ) : consultations.length === 0 ? (
          <p className="text-sm text-base-content/50">No consultations recorded.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {consultations.map((consultation) => (
              <button
                key={consultation.id || consultation._id}
                type="button"
                onClick={() => setSelectedConsultation(consultation)}
                className="text-left p-4 rounded-lg border border-base-300 bg-base-200/30 transition-colors hover:border-primary/50 hover:bg-base-200/60"
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="badge badge-sm badge-primary">Consultation</span>
                  <span className="text-xs text-base-content/50">
                    {consultation.createdAt ? formatNigeriaDate(consultation.createdAt) : '—'}
                  </span>
                </div>
                <p className="text-sm font-medium text-base-content line-clamp-2">
                  {consultation.diagnosis || 'Pending diagnosis'}
                </p>
                {consultation.visitReason && (
                  <span className="badge badge-ghost badge-xs capitalize mt-2">
                    {consultation.visitReason}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
      </section>

      {isAntenatalEligible && <section className="bg-base-100 rounded-xl shadow-sm border border-base-200 p-5">
        <h2 className="text-lg font-bold text-primary mb-4">Antenatal</h2>
        {antenatalLoading ? (
          <div className="flex items-center justify-center py-6 gap-2 text-base-content/60">
            <span className="loading loading-spinner loading-sm" />
            <span className="text-sm">Loading antenatal records...</span>
          </div>
        ) : antenatalError ? (
          <p className="text-sm text-error">Could not load antenatal history.</p>
        ) : antenatalRecords.length === 0 ? (
          <p className="text-sm text-base-content/50">No antenatal records found.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {antenatalRecords.map((record, index) => {
              const pregnancy = pregnancyOf(record);
              return (
                <button
                  key={record.id || record._id || record.__wrapperId || index}
                  type="button"
                  onClick={() => setSelectedAntenatal(record)}
                  className="text-left p-4 rounded-lg border border-base-300 bg-base-200/30 transition-colors hover:border-accent/50 hover:bg-base-200/60"
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="badge badge-sm badge-accent">Antenatal</span>
                    <span className="text-xs text-base-content/50">
                      {record.createdAt ? formatNigeriaDate(record.createdAt) : '—'}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-base-content">
                    {pregnancy?.EDD
                      ? `EDD: ${formatNigeriaDate(pregnancy.EDD)}`
                      : `Antenatal Record #${antenatalRecords.length - index}`}
                  </p>
                  {pregnancy?.durationOfPregnancyInWeek != null && (
                    <span className="badge badge-ghost badge-xs mt-2">
                      {pregnancy.durationOfPregnancyInWeek} wks
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </section>}

      {selectedConsultation && (
        <ConsultationDetailModal
          consultation={selectedConsultation}
          onClose={() => setSelectedConsultation(null)}
        />
      )}
      {isAntenatalEligible && selectedAntenatal && (
        <AntenatalDetailModal
          antenatalRecord={selectedAntenatal}
          patientId={patientId}
          patient={patient}
          onClose={() => setSelectedAntenatal(null)}
        />
      )}
    </>
  );
};

export default ConsultationAntenatalHistory;
