import React from 'react'
import { FaBed, FaHistory } from 'react-icons/fa'

const AdmissionListTabs = ({
  selectedTab,
  onSelect,
  currentKey = 'current',
  currentLabel = 'Current Admissions',
  currentCount,
}) => (
  <div role="tablist" className="tabs tabs-boxed bg-base-200 w-fit">
    <button
      role="tab"
      aria-selected={selectedTab === currentKey}
      onClick={() => onSelect(currentKey)}
      className={`tab gap-2 ${selectedTab === currentKey ? 'tab-active' : ''}`}
    >
      <FaBed className="h-3.5 w-3.5" />
      {currentLabel}{Number.isFinite(currentCount) ? ` (${currentCount})` : ''}
    </button>
    <button
      role="tab"
      aria-selected={selectedTab === 'history'}
      onClick={() => onSelect('history')}
      className={`tab gap-2 ${selectedTab === 'history' ? 'tab-active' : ''}`}
    >
      <FaHistory className="h-3.5 w-3.5" />
      History
    </button>
  </div>
)

export default AdmissionListTabs
