import React, { useEffect, useMemo, useState } from 'react';
import { api, getUser } from '../services/api';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { ErrorBox, PageHeader, SearchableSelect, Toolbar } from '../components/Ui';
import WardFilter from '../components/WardFilter';
import { useWardFilter } from '../wardFilter';
import { formatWardLabel, formatWardNumber } from '../wardFormat';

const configs = {
  'all-data': { title: 'All data pack (सर्व मुख्य डेटा)', pdfTitle: 'All Data Pack', bundle: true },
  'all-reports': { title: 'All report types (प्रत्येक अहवाल)', pdfTitle: 'All Report Types', bundle: true },
  citizens: { title: 'Citizen report (नागरिक अहवाल)', pdfTitle: 'Citizen Directory Report' },
  voters: { title: 'Voters report (मतदार अहवाल)', pdfTitle: 'Registered Voters Report' },
  nonVoters: { title: 'Non-voters report (अमतदार अहवाल)', pdfTitle: 'Non-Voters Directory Report' },
  retiredPersons: { title: 'Retired persons report (निवृत्त नागरिक)', pdfTitle: 'Retired Citizens Report' },
  outOfCity: { title: 'Out of city people (गावाबाहेर नागरिक)', pdfTitle: 'Out-of-City Citizens Report' },
  outOfCityVoters: { title: 'Out of city voters (गावाबाहेर मतदार)', pdfTitle: 'Out-of-City Voters Report' },
  families: { title: 'Family report (कुटुंब अहवाल)', pdfTitle: 'Household & Family Register' },
  houses: { title: 'House report (घर / मालमत्ता अहवाल)', pdfTitle: 'Houses & Property Register' },
  shops: { title: 'Shops & offices (दुकाने व व्यावसायिक आस्थापने)', pdfTitle: 'Commercial Shops & Offices Report' },
  birthdays: { title: 'Birthday report (वाढदिवस अहवाल)', pdfTitle: 'Citizen Birthdays Register' },
  followup: { title: '18+ Follow-up report (१८+ नवीन मतदार नोंदणी)', pdfTitle: '18+ First-Time Voter Follow-up Report' },
  complaints: { title: 'Complaints report (तक्रारी अहवाल)', pdfTitle: 'Civic Complaints & Grievance Report' },
  wards: { title: 'Ward / Area report (प्रभाग माहिती)', pdfTitle: 'Ward & Colony Directory' }
};

const QUICK_REPORT_TYPES = [
  { key: 'all-data', label: 'All Data Pack', badge: 'Excel Bundle' },
  { key: 'citizens', label: 'Citizens' },
  { key: 'voters', label: 'Voters' },
  { key: 'families', label: 'Families' },
  { key: 'houses', label: 'Houses' },
  { key: 'complaints', label: 'Complaints' },
  { key: 'followup', label: '18+ Voters' },
  { key: 'birthdays', label: 'Birthdays' },
];

const SHEET_LABELS = {
  citizens: 'Citizens',
  voters: 'Voters',
  nonVoters: 'Non-voters',
  retiredPersons: 'Retired',
  outOfCity: 'Out of city',
  outOfCityVoters: 'Out of city voters',
  families: 'Families',
  houses: 'Houses',
  shops: 'Shops & offices',
  birthdays: 'Birthdays',
  followup: '18+ follow-up',
  complaints: 'Complaints',
  wards: 'Wards & areas',
};

const AGE_SUPPORT_TYPES = ['all-data', 'all-reports', 'citizens', 'retiredPersons', 'voters', 'nonVoters', 'outOfCity', 'outOfCityVoters', 'birthdays', 'followup'];
const GENDER_SUPPORT_TYPES = ['all-data', 'all-reports', 'citizens', 'retiredPersons', 'voters', 'nonVoters', 'outOfCity', 'outOfCityVoters', 'birthdays', 'followup'];
const VOTER_SUPPORT_TYPES = ['all-data', 'all-reports', 'citizens', 'retiredPersons', 'outOfCity'];
const PRESENCE_SUPPORT_TYPES = ['all-data', 'all-reports', 'citizens', 'retiredPersons', 'voters', 'nonVoters'];

function pdfSafeText(value) {
  if (value === null || value === undefined || value === '') return '—';
  const cleaned = String(value)
    .replace(/\s*\([^)]*[\u0900-\u097F]+[^)]*\)/g, '')
    .replace(/[\u0900-\u097F]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || '—';
}

export default function Reports() {
  const currentUser = getUser();
  const { selectedWardId, ward } = useWardFilter();
  const [wards, setWards] = useState([]);
  const [type, setType] = useState('all-data');
  const [areaId, setAreaId] = useState('');
  const [ageFilter, setAgeFilter] = useState('');
  const [minAge, setMinAge] = useState('');
  const [maxAge, setMaxAge] = useState('');
  const [gender, setGender] = useState('');
  const [voterStatus, setVoterStatus] = useState('');
  const [presenceStatus, setPresenceStatus] = useState('');
  const [complaintStatus, setComplaintStatus] = useState('');
  const [search, setSearch] = useState('');

  const [count, setCount] = useState(null);
  const [breakdown, setBreakdown] = useState(null);
  const [counting, setCounting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [busyFormat, setBusyFormat] = useState('');
  const [previewRows, setPreviewRows] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.wards().then(r => setWards(r.data || [])).catch(() => setWards([]));
  }, []);
  const selectedWard = wards.find(w => String(w.id) === String(selectedWardId)) || ward;
  const areas = useMemo(() => {
    return selectedWardId
      ? (selectedWard?.areas || selectedWard?.Areas || [])
      : wards.flatMap(w => (w.areas || w.Areas || []).map(a => ({ ...a, wardNumber: w.wardNumber })));
  }, [wards, selectedWard, selectedWardId]);
  const areaFilterList = useMemo(() => areas.filter(a => a.id && !a.official && !String(a.id).startsWith('display-')), [areas]);

  useEffect(() => {
    setAreaId('');
  }, [selectedWardId]);

  const hasAgeSupport = AGE_SUPPORT_TYPES.includes(type);
  const hasGenderSupport = GENDER_SUPPORT_TYPES.includes(type);
  const hasVoterSupport = VOTER_SUPPORT_TYPES.includes(type);
  const hasPresenceSupport = PRESENCE_SUPPORT_TYPES.includes(type);
  const isComplaints = type === 'complaints' || type === 'all-data' || type === 'all-reports';
  const isBundle = type === 'all-data' || type === 'all-reports';
  const sheetCount = breakdown ? Object.keys(breakdown).length : (isBundle ? (type === 'all-reports' ? 13 : 6) : 1);

  const ageFilterLabel = {
    '': 'All ages',
    'senior': '60+ Senior citizens',
    'adult': '18 - 59 Adults',
    'youth': '18 - 25 Youth',
    'below18': 'Below 18',
    'custom': `Age ${minAge || 0} to ${maxAge || 'max'}`
  }[ageFilter] || '';

  function buildParams() {
    const p = {};
    if (selectedWardId) p.wardId = selectedWardId;
    if (areaId) p.areaId = areaId;
    if (hasAgeSupport && ageFilter) {
      p.ageFilter = ageFilter;
      if (ageFilter === 'custom') {
        if (minAge !== '') p.minAge = minAge;
        if (maxAge !== '') p.maxAge = maxAge;
      }
    }
    if (hasGenderSupport && gender) p.gender = gender;
    if (hasVoterSupport && voterStatus) p.voterStatus = voterStatus;
    if (hasPresenceSupport && presenceStatus) p.presenceStatus = presenceStatus;
    if (isComplaints && complaintStatus) p.status = complaintStatus;
    if (search.trim()) p.search = search.trim();
    return p;
  }

  useEffect(() => {
    let cancelled = false;
    setCounting(true);
    setPreviewRows(null);
    const timer = setTimeout(async () => {
      try {
        const p = buildParams();
        const res = await api.exportCount(type, p);
        if (!cancelled) {
          setCount(typeof res.count === 'number' ? res.count : null);
          setBreakdown(res.breakdown || null);
          setCounting(false);
        }
      } catch (err) {
        if (!cancelled) {
          setCounting(false);
          setCount(null);
          setBreakdown(null);
        }
      }
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [type, selectedWardId, areaId, ageFilter, minAge, maxAge, gender, voterStatus, presenceStatus, complaintStatus, search]);

  function selectReportType(nextType) {
    setType(nextType || 'all-data');
    setAgeFilter('');
    setMinAge('');
    setMaxAge('');
    setGender('');
    setVoterStatus('');
    setPresenceStatus('');
    setComplaintStatus('');
    setBreakdown(null);
    setPreviewRows(null);
  }

  function clearFilters() {
    setAreaId('');
    setAgeFilter('');
    setMinAge('');
    setMaxAge('');
    setGender('');
    setVoterStatus('');
    setPresenceStatus('');
    setComplaintStatus('');
    setSearch('');
  }

  const hasActiveFilters = Boolean(
    areaId || ageFilter || minAge || maxAge || gender || voterStatus || presenceStatus || complaintStatus || search
  );

  async function togglePreview() {
    if (previewRows !== null) {
      setPreviewRows(null);
      return;
    }
    if (isBundle) return;
    setPreviewLoading(true);
    setError('');
    try {
      const res = await api.exportRows(type, buildParams());
      setPreviewRows((res.data || []).slice(0, 10));
    } catch (e) {
      setError(e.message || 'Unable to load preview.');
    } finally {
      setPreviewLoading(false);
    }
  }

  async function excel() {
    setBusy(true);
    setBusyFormat('xlsx');
    setError('');
    try {
      const p = buildParams();
      await api.exportDownload(type, { ...p, format: 'xlsx' });
      window.dispatchEvent(new CustomEvent('ward:toast', {
        detail: { type: 'success', message: isBundle
          ? 'Excel downloaded — each dataset is on its own sheet.'
          : `Excel downloaded for ${configs[type]?.pdfTitle || type}.` }
      }));
    } catch (e) {
      setError(e.message || 'Excel export failed. Please try again.');
    } finally {
      setBusy(false);
      setBusyFormat('');
    }
  }

  async function pdf() {
    if (isBundle) {
      setError('Combined export is Excel only. Choose one report type for PDF.');
      return;
    }
    setBusy(true);
    setBusyFormat('pdf');
    setError('');
    try {
      const p = buildParams();
      const res = await api.exportRows(type, p);
      const rows = res.data || [];
      if (!rows.length) {
        setError('No data found for the selected criteria.');
        return;
      }
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      const pageW = doc.internal.pageSize.getWidth();
      const pageH = doc.internal.pageSize.getHeight();
      const scopeText = pdfSafeText(selectedWardId ? formatWardLabel(selectedWard, 'Selected ward') : 'All Wards');
      const colonyObj = areas.find(a => a.id === areaId);
      const colonyText = pdfSafeText(areaId ? (colonyObj?.name || 'Selected colony') : 'All Colonies');
      const reportTitle = configs[type]?.pdfTitle || 'Ward Report';
      const generatedStr = new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
      const totalCount = res.count || rows.length;
      const activeParts = [
        hasAgeSupport && ageFilter ? `Age: ${ageFilterLabel}` : '',
        hasGenderSupport && gender ? `Gender: ${gender}` : '',
        hasVoterSupport && voterStatus ? `Voter: ${voterStatus}` : '',
        hasPresenceSupport && presenceStatus ? `Presence: ${presenceStatus}` : '',
        isComplaints && complaintStatus ? `Status: ${complaintStatus}` : '',
        search.trim() ? `Keyword: "${pdfSafeText(search.trim())}"` : '',
      ].filter(Boolean);

      // Executive Page-1 Navy Banner
      doc.setFillColor(15, 41, 74);
      doc.rect(0, 0, pageW, 21, 'F');
      doc.setFillColor(13, 148, 136);
      doc.rect(0, 21, pageW, 1.1, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(153, 246, 228);
      doc.text('WARDSETU MUNICIPAL SYSTEM  |  OFFICIAL RECORD EXPORT', 10, 7.5);

      doc.setFontSize(14);
      doc.setTextColor(255, 255, 255);
      doc.text(reportTitle.toUpperCase(), 10, 15.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(226, 232, 240);
      doc.text(`Generated: ${generatedStr}`, pageW - 10, 8, { align: 'right' });
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(255, 255, 255);
      doc.text(`Total Records: ${Number(totalCount).toLocaleString('en-IN')}`, pageW - 10, 15.5, { align: 'right' });

      // Scope & Filter Summary Card
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(219, 227, 238);
      doc.roundedRect(10, 24.5, pageW - 20, 10.5, 1.5, 1.5, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(30, 58, 95);
      doc.text(`Scope: ${scopeText}  •  ${colonyText}`, 14, 29.2);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(71, 85, 105);
      doc.text(
        `Filters: ${activeParts.length ? activeParts.join('  |  ') : 'None (Full scoped list)'}`,
        14,
        33.4
      );
      doc.text(`Prepared by: ${pdfSafeText(currentUser?.name || 'WardSetu Desk')}`, pageW - 14, 29.2, { align: 'right' });

      const rawHeaders = Object.keys(rows[0]);
      const headers = ['Sr.', ...rawHeaders];
      const maxPdfRows = 1500;
      const body = rows.slice(0, maxPdfRows).map((r, idx) => [
        String(idx + 1),
        ...rawHeaders.map(h => pdfSafeText(r[h]))
      ]);

      const columnStyles = { 0: { halign: 'center', cellWidth: 10, fontStyle: 'bold', textColor: [100, 116, 139] } };
      rawHeaders.forEach((h, i) => {
        const key = h.toLowerCase();
        const center = /age|ward|count|pincode|page|serial|mobile|phone|dob|date|gender|status|type|house no/.test(key);
        columnStyles[i + 1] = { halign: center ? 'center' : 'left', overflow: 'linebreak' };
      });

      autoTable(doc, {
        startY: 38,
        head: [headers],
        body,
        theme: 'grid',
        tableWidth: 'auto',
        styles: {
          font: 'helvetica',
          fontSize: 7.2,
          cellPadding: { top: 2.3, bottom: 2.3, left: 2.2, right: 2.2 },
          valign: 'middle',
          overflow: 'linebreak',
          lineColor: [226, 232, 240],
          lineWidth: 0.2,
          textColor: [15, 23, 42]
        },
        headStyles: {
          fillColor: [30, 58, 95],
          textColor: 255,
          fontStyle: 'bold',
          halign: 'center',
          valign: 'middle',
          fontSize: 7.5,
          cellPadding: 2.8
        },
        alternateRowStyles: { fillColor: [248, 250, 252] },
        columnStyles,
        margin: { left: 10, right: 10, top: 15, bottom: 13 },
        didParseCell: function (hookData) {
          if (hookData.section !== 'body') return;
          const val = String(hookData.cell.raw || '').toUpperCase();
          if (val === 'RESOLVED' || val === 'ACTIVE' || val === 'COMPLETED' || val === 'VOTER') {
            hookData.cell.styles.textColor = [4, 120, 87];
            hookData.cell.styles.fontStyle = 'bold';
          } else if (val === 'PENDING' || val === 'IN_PROGRESS' || val === 'ASSIGNED' || val === 'MEDIUM') {
            hookData.cell.styles.textColor = [180, 83, 9];
            hookData.cell.styles.fontStyle = 'bold';
          } else if (val === 'REJECTED' || val === 'URGENT' || val === 'HIGH' || val === 'OUT_OF_CITY') {
            hookData.cell.styles.textColor = [185, 28, 28];
            hookData.cell.styles.fontStyle = 'bold';
          }
        }
      });

      const totalPages = doc.getNumberOfPages();
      for (let pageNo = 1; pageNo <= totalPages; pageNo += 1) {
        doc.setPage(pageNo);
        if (pageNo > 1) {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8.5);
          doc.setTextColor(30, 58, 95);
          doc.text(`WardSetu · ${reportTitle}`, 10, 9.5);
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.5);
          doc.setTextColor(100, 116, 139);
          doc.text(`${scopeText} · ${colonyText}`, pageW - 10, 9.5, { align: 'right' });
          doc.setDrawColor(226, 232, 240);
          doc.line(10, 11.5, pageW - 10, 11.5);
        }
        doc.setDrawColor(226, 232, 240);
        doc.line(10, pageH - 10, pageW - 10, pageH - 10);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(100, 116, 139);
        doc.text('WardSetu Municipal Office · Confidential Official Export', 10, pageH - 5.5);
        doc.setFont('helvetica', 'bold');
        doc.text(`Page ${pageNo} of ${totalPages}`, pageW - 10, pageH - 5.5, { align: 'right' });
      }

      if (rows.length > maxPdfRows) {
        window.dispatchEvent(new CustomEvent('ward:toast', {
          detail: { type: 'info', message: `PDF generated with first 1,500 records. For all ${totalCount} records, download the Excel file.` }
        }));
      }
      doc.save(`ward-${type}${areaId ? '-colony' : ''}-${Date.now()}.pdf`);
      window.dispatchEvent(new CustomEvent('ward:toast', {
        detail: { type: 'success', message: `PDF exported cleanly (${Math.min(rows.length, maxPdfRows)} records, ${totalPages} page${totalPages > 1 ? 's' : ''}).` }
      }));
    } catch (e) {
      setError(e.message || 'PDF export failed. Please try again.');
    } finally {
      setBusy(false);
      setBusyFormat('');
    }
  }

  const areaOptions = [
    { value: '', label: 'None' },
    ...areaFilterList.map(a => ({
      value: a.id,
      label: `${a.wardNumber ? formatWardNumber(a.wardNumber) + ' · ' : ''}${a.name}`
    }))
  ];

  const typeOptions = [
    { value: 'all-data', label: configs['all-data'].title, hint: '6 Excel sheets · citizens, families, houses, shops, complaints, wards' },
    { value: 'all-reports', label: configs['all-reports'].title, hint: 'Every report type as a separate Excel sheet' },
    ...Object.entries(configs)
      .filter(([k]) => k !== 'all-data' && k !== 'all-reports')
      .map(([k, v]) => ({ value: k, label: v.title }))
  ];

  const ageOptions = [
    { value: '', label: 'None' },
    { value: 'senior', label: '60+ Senior citizens (ज्येष्ठ नागरिक)' },
    { value: 'adult', label: '18 – 59 Adults (प्रौढ नागरिक)' },
    { value: 'youth', label: '18 – 25 Youth (तरुण नागरिक)' },
    { value: 'below18', label: 'Below 18 Children / Minors (१८ वर्षांखालील)' },
    { value: 'custom', label: 'Custom age range (विशिष्ट वयोगट)...' }
  ];

  const genderOptions = [
    { value: '', label: 'None' },
    { value: 'MALE', label: 'Male (पुरुष)' },
    { value: 'FEMALE', label: 'Female (स्त्री / महिला)' },
    { value: 'OTHER', label: 'Other (इतर)' }
  ];

  const voterOptions = [
    { value: '', label: 'None' },
    { value: 'VOTER', label: 'Voters only (मतदार)' },
    { value: 'NON_VOTER', label: 'Non-voters only (अमतदार)' },
    { value: 'NOT_SPECIFIED', label: 'Not specified (नोंद नसलेले)' }
  ];

  const presenceOptions = [
    { value: '', label: 'None' },
    { value: 'AT_HOME', label: 'At house (घरी उपस्थित)' },
    { value: 'OUT_OF_CITY', label: 'Out of city (गावाबाहेर / परगावी)' }
  ];

  const complaintOptions = [
    { value: '', label: 'None' },
    { value: 'PENDING', label: 'Pending (प्रलंबित)' },
    { value: 'IN_PROGRESS', label: 'In progress (प्रगतीपथावर)' },
    { value: 'RESOLVED', label: 'Resolved (निकाली काढलेली)' },
    { value: 'REJECTED', label: 'Rejected (नाकारलेली)' }
  ];

  return (
    <div className="reports-page reports-studio-page">
      <PageHeader
        kicker="DATA EXPORTS"
        title="Reports & Export Studio"
        subtitle="Select a ward scope and report dataset, refine with precision filters, and download executive Excel or formatted A4 PDF reports."
      />
      <ErrorBox error={error} />

      <div className="report-quick-strip" role="tablist" aria-label="Quick report presets">
        {QUICK_REPORT_TYPES.map((q) => (
          <button
            key={q.key}
            type="button"
            role="tab"
            aria-selected={type === q.key}
            className={`report-quick-chip ${type === q.key ? 'is-active' : ''}`}
            onClick={() => selectReportType(q.key)}
          >
            <span>{q.label}</span>
            {q.badge ? <small>{q.badge}</small> : null}
          </button>
        ))}
      </div>

      <section className="panel report-panel report-studio-panel">
        <div className="report-section-head">
          <div>
            <span className="report-step-tag">STEP 1 · SCOPE & DATASET</span>
            <h3>Choose ward, colony, and report format</h3>
          </div>
          <div className="report-count-badge">
            {counting
              ? 'Calculating records…'
              : isBundle
                ? `${count !== null ? Number(count).toLocaleString('en-IN') : '0'} rows · ${sheetCount} sheets`
                : `${count !== null ? Number(count).toLocaleString('en-IN') : '0'} matching records`}
          </div>
        </div>

        <Toolbar>
          <WardFilter />
          <SearchableSelect
            label="Colony / Area"
            value={areaId}
            onChange={setAreaId}
            options={areaOptions}
            placeholder="None"
          />
          <SearchableSelect
            label="What to export"
            value={type}
            clearable={false}
            onChange={selectReportType}
            options={typeOptions}
            placeholder="All data or one report…"
            searchPlaceholder="Search export type…"
          />
          {hasAgeSupport && (
            <SearchableSelect
              label="Age filter"
              value={ageFilter}
              onChange={setAgeFilter}
              options={ageOptions}
              placeholder="None"
            />
          )}
        </Toolbar>

        {hasAgeSupport && ageFilter === 'custom' && (
          <div className="report-age-range">
            <label>
              Min age
              <input
                type="number"
                min="0"
                max="120"
                inputMode="numeric"
                value={minAge}
                onChange={e => setMinAge(e.target.value)}
                placeholder="0"
              />
            </label>
            <label>
              Max age
              <input
                type="number"
                min="0"
                max="120"
                inputMode="numeric"
                value={maxAge}
                onChange={e => setMaxAge(e.target.value)}
                placeholder="100"
              />
            </label>
          </div>
        )}

        <div className="report-step-divider">
          <span className="report-step-tag">STEP 2 · PRECISION FILTERS</span>
        </div>

        <Toolbar className="report-extra-filters">
          {hasGenderSupport && (
            <SearchableSelect
              label="Gender filter"
              value={gender}
              onChange={setGender}
              options={genderOptions}
              placeholder="None"
            />
          )}
          {hasVoterSupport && (
            <SearchableSelect
              label="Voter status"
              value={voterStatus}
              onChange={setVoterStatus}
              options={voterOptions}
              placeholder="None"
            />
          )}
          {hasPresenceSupport && (
            <SearchableSelect
              label="Where now"
              value={presenceStatus}
              onChange={setPresenceStatus}
              options={presenceOptions}
              placeholder="None"
            />
          )}
          {isComplaints && (
            <SearchableSelect
              label="Complaint status"
              value={complaintStatus}
              onChange={setComplaintStatus}
              options={complaintOptions}
              placeholder="None"
            />
          )}
          <div className="report-search-field">
            <span className="section-label">Search keyword</span>
            <input
              type="search"
              enterKeyHint="search"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search name, mobile, etc.…"
            />
          </div>
        </Toolbar>

        <div className="report-scope-bar">
          <div className="report-scope-copy">
            <strong>Active Scope:</strong>{' '}
            <span className="report-scope-pill">{selectedWardId ? formatWardLabel(selectedWard, 'Selected ward') : 'All wards'}</span>
            <span className="report-scope-pill">{areaId ? (areas.find(a => a.id === areaId)?.name || 'Selected colony') : 'All colonies'}</span>
            {hasAgeSupport && ageFilter && <span className="report-scope-pill is-filter">Age: {ageFilterLabel}</span>}
            {hasGenderSupport && gender && <span className="report-scope-pill is-filter">Gender: {gender === 'MALE' ? 'Male' : gender === 'FEMALE' ? 'Female' : gender}</span>}
            {hasVoterSupport && voterStatus && <span className="report-scope-pill is-filter">Voter: {voterStatus}</span>}
            {hasPresenceSupport && presenceStatus && <span className="report-scope-pill is-filter">{presenceStatus === 'OUT_OF_CITY' ? 'Out of city' : 'At house'}</span>}
            {isComplaints && complaintStatus && <span className="report-scope-pill is-filter">Status: {complaintStatus}</span>}
            {search && <span className="report-scope-pill is-filter">Keyword: "{search}"</span>}
          </div>
        </div>

        {isBundle && breakdown && !counting && (
          <div className="report-breakdown-block">
            <div className="report-breakdown-caption">Included sheets (tap any sheet to export as single PDF):</div>
            <div className="report-sheet-chips">
              {Object.entries(breakdown).map(([key, n]) => (
                <button
                  key={key}
                  type="button"
                  className="report-sheet-pill"
                  onClick={() => selectReportType(key)}
                  title={`Switch to ${SHEET_LABELS[key] || key} report`}
                >
                  <span>{SHEET_LABELS[key] || key}</span>
                  <strong>{Number(n).toLocaleString('en-IN')}</strong>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="export-actions">
          <button
            type="button"
            className="primary-btn report-btn-excel"
            disabled={busy || counting}
            onClick={excel}
          >
            {busy && busyFormat === 'xlsx' ? 'Generating Excel…' : <><span>⤓</span> {isBundle ? 'Download All Sheets (.xlsx)' : 'Download Excel (.xlsx)'}</>}
          </button>
          <button
            type="button"
            className="ghost-btn report-btn-pdf"
            disabled={busy || isBundle || counting}
            title={isBundle ? 'PDF is available after you pick one report type' : 'Download Executive Landscape PDF'}
            onClick={pdf}
          >
            {busy && busyFormat === 'pdf' ? 'Preparing PDF…' : <><span>📄</span> Download Executive PDF</>}
          </button>
          {!isBundle && (
            <button
              type="button"
              className="ghost-btn report-btn-preview"
              disabled={busy || previewLoading || counting}
              onClick={togglePreview}
            >
              {previewLoading ? 'Loading preview…' : (previewRows !== null ? 'Hide Sample' : 'Preview Sample (10)')}
            </button>
          )}
          {hasActiveFilters && (
            <button
              type="button"
              className="ghost-btn report-reset"
              onClick={clearFilters}
            >
              ↺ Reset filters
            </button>
          )}
        </div>
        {isBundle && (
          <p className="report-pdf-note">Tip: Combined packs download as formatted multi-sheet Excel workbooks. Tap any sheet pill above or select one report type to export an executive A4 PDF.</p>
        )}

        {previewRows !== null && !isBundle && (
          <div className="report-preview-card">
            <div className="report-preview-head">
              <strong>Sample Preview · {configs[type]?.pdfTitle || type}</strong>
              <span>Showing {previewRows.length} of {count !== null ? Number(count).toLocaleString('en-IN') : previewRows.length} records</span>
            </div>
            {!previewRows.length ? (
              <div className="report-preview-empty">No matching records for these filters.</div>
            ) : (
              <div className="table-wrap report-preview-table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Sr.</th>
                      {Object.keys(previewRows[0]).slice(0, 8).map((col) => (
                        <th key={col}>{col}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {previewRows.map((row, idx) => (
                      <tr key={idx}>
                        <td data-label="Sr.">{idx + 1}</td>
                        {Object.keys(previewRows[0]).slice(0, 8).map((col) => (
                          <td key={col} data-label={col}>{row[col] === null || row[col] === undefined || row[col] === '' ? '—' : String(row[col])}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
