/* =============================================
   FINCORE — MICROFINANCE ADMIN
   app.js — Customer Module Logic
   ============================================= */

'use strict';

/* ===== UTILITIES ============================================== */
const $ = (sel, ctx = document) => ctx.querySelector(sel);
const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];

function fmt(n) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(n);
}

function fmtDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d)) return iso;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function fmtDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d)) return iso;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) + ', ' +
    d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
}

function initials(name) {
  if (!name) return '?';
  const parts = name.trim().split(' ');
  return (parts[0]?.[0] || '') + (parts[1]?.[0] || '');
}

/* ===== RECENT COLLECTION CHECKER ============================== */
function isRecentCollection(dateTimeString) {
  if (!dateTimeString) return false;
  try {
    const lastInstallDate = new Date(dateTimeString);
    const now = new Date();
    const diffMs = now - lastInstallDate;
    const diff24Hours = 24 * 60 * 60 * 1000; // 24 hours in milliseconds
    return diffMs < diff24Hours && diffMs >= 0;
  } catch (err) {
    console.error('Error checking recent collection:', err);
    return false;
  }
}

/* ===== HEADER CLOCK ========================================== */
function startClock() {
  const el = $('#headerTime');
  if (!el) return;
  const tick = () => {
    const now = new Date();
    el.textContent = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
  };
  tick();
  setInterval(tick, 1000);
}

/* ===== SIDEBAR TOGGLE ======================================== */
function initSidebar() {
  const sidebar = $('#sidebar');
  const overlay = $('#sidebarOverlay');
  const btn = $('#hamburgerBtn');

  const open = () => { sidebar.classList.add('open'); overlay.classList.add('open'); };
  const close = () => { sidebar.classList.remove('open'); overlay.classList.remove('open'); };

  btn?.addEventListener('click', () => sidebar.classList.contains('open') ? close() : open());
  overlay?.addEventListener('click', close);
}

/* ===== NAVIGATION ============================================ */
function initNavigation() {
  const navItems = $$('.nav-item');
  const sections = $$('.section');
  const breadcrumb = $('#breadcrumbParent');

  navItems.forEach(item => {
    item.addEventListener('click', e => {
      e.preventDefault();
      const target = item.dataset.section;

      navItems.forEach(n => n.classList.remove('active'));
      sections.forEach(s => s.classList.remove('active'));

      item.classList.add('active');
      const section = $(`#section-${target}`);
      if (section) section.classList.add('active');

      if (breadcrumb) {
        breadcrumb.textContent = item.querySelector('.nav-label')?.textContent.trim() || '';
      }

      // Close sidebar on mobile
      if (window.innerWidth <= 860) {
        $('#sidebar')?.classList.remove('open');
        $('#sidebarOverlay')?.classList.remove('open');
      }
    });
  });
}

/* ===== TOAST ================================================= */
let toastTimer = null;
function showToast(msg, type = 'info') {
  const t = $('#globalToast');
  if (!t) return;
  t.className = `global-toast ${type}`;
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), 3800);
}

/* ===== MODAL ================================================= */
function showSuccessModal(customerId, name) {
  const modal = $('#successModal');
  $('#modalSub').textContent = 'New customer has been successfully registered in the system.';
  $('#modalCustId').textContent = '🆔 ' + customerId;
  $('#modalCustName').textContent = '👤 ' + name;
  modal?.classList.remove('hidden');
}

$('#modalCloseBtn')?.addEventListener('click', () => {
  $('#successModal')?.classList.add('hidden');
  setViewMode(lastViewMode);
});

/* ===== VIEW MODE ============================================= */
let lastViewMode = 'group';

function setViewMode(mode) {
  const body = $('#customerBody');
  const chips = $$('.view-chip');
  const toggleGroup = $('#customerViewToggleGroup');
  
  if (!body) return;
  
  // Track the previous state unless entering a detail sub-view
  if (mode !== 'detail') {
    lastViewMode = mode;
  }

  body.className = 'customer-body view-' + mode;
  chips.forEach(c => {
    c.classList.toggle('active', c.dataset.view === mode);
  });
  
  // Hide view chips when in detail mode
  if(toggleGroup) {
      toggleGroup.style.display = mode === 'detail' ? 'none' : 'flex';
  }
}

function initViewToggle() {
  $$('.view-chip').forEach(chip => {
    chip.addEventListener('click', () => setViewMode(chip.dataset.view));
  });
  
  $('#backToCustomersBtn')?.addEventListener('click', () => {
    setViewMode(lastViewMode);
  });
  
  // Default mode
  setViewMode('group');
}

/* ===== GROUP SEARCH & SORTING MODULE ========================== */
let currentGroupCustomers = [];
let currentSortCol = '';
let currentSortAsc = true;

async function fetchGroupsForDropdown() {
    try {
        const res = await fetch(`${BASE_URL}/group`);
        if(res.ok) {
            const data = await res.json();
            const groups = Array.isArray(data) ? data : (data.data || data.content || []);
            const sel = $('#groupSelect');
            if(sel) {
                sel.innerHTML = '<option value="">— Select a Group —</option>' +
                    groups.map(g => `<option value="${g.id}">${escHtml(g.name)}</option>`).join('');
          }
        }
    } catch(err) {
        console.error('Failed to load groups for dropdown:', err);
    }
}

function initGroupSearch() {
    fetchGroupsForDropdown();

    $('#groupSelect')?.addEventListener('change', async (e) => {
        const groupId = e.target.value;
        const tbody = $('#customerListBody');
        const emptyState = $('#groupEmptyState');
        const tableWrap = $('#customerTableWrap');
        
        if(!groupId) {
            currentGroupCustomers = [];
            if(emptyState) emptyState.classList.remove('hidden');
            if(tableWrap) tableWrap.classList.add('hidden');
            if(tbody) tbody.innerHTML = '';
            return;
        }

        try {
            const res = await fetch(`${BASE_URL}/customer/group/${groupId}`);
            if(res.ok) {
                const data = await res.json();
                currentGroupCustomers = Array.isArray(data) ? data : (data.data || []);
                
                if(emptyState) emptyState.classList.add('hidden');
                if(tableWrap) tableWrap.classList.remove('hidden');
                
                // reset sort on new data
                currentSortCol = '';
                updateSortIndicators();
                renderCustomerTable();
            }
        } catch(err) {
            console.error('Failed to load customers for group:', err);
            showToast('Unable to fetch customers for this group.', 'error');
        }
    });

    $$('.sortable').forEach(th => {
        th.addEventListener('click', () => {
            const col = th.dataset.sort;
            if(currentSortCol === col) {
                currentSortAsc = !currentSortAsc;
            } else {
                currentSortCol = col;
                currentSortAsc = true;
            }
            updateSortIndicators();
            sortAndRenderCustomers();
        });
    });
}

function updateSortIndicators() {
    $$('.sortable .sort-indicator').forEach(el => el.innerHTML = '');
    if(currentSortCol) {
        const th = $(`th[data-sort="${currentSortCol}"]`);
        if(th) {
            const indicator = th.querySelector('.sort-indicator');
            if(indicator) {
                indicator.innerHTML = currentSortAsc ?
                    '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="18 15 12 9 6 15"/></svg>' :
                    '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="6 9 12 15 18 9"/></svg>';
            }
        }
    }
}

function sortAndRenderCustomers() {
    if(currentSortCol) {
        currentGroupCustomers.sort((a, b) => {
            let valA = a[currentSortCol] || '';
            let valB = b[currentSortCol] || '';
            if(typeof valA === 'string') valA = valA.toLowerCase();
            if(typeof valB === 'string') valB = valB.toLowerCase();

            if(valA < valB) return currentSortAsc ? -1 : 1;
            if(valA > valB) return currentSortAsc ? 1 : -1;
            return 0;
        });
    }
    renderCustomerTable();
}

function renderCustomerTable() {
    const tbody = $('#customerListBody');
    if(!tbody) return;
    
    if(currentGroupCustomers.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align: center; padding: 20px; color: var(--text-muted);">No customers found in this group.</td></tr>';
        return;
    }

    tbody.innerHTML = currentGroupCustomers.map(c => `
        <tr class="customer-row" data-id="${escHtml(c.customerId)}">
            <td><span class="group-id-chip">${escHtml(c.customerId)}</span></td>
            <td>${escHtml(c.name)}</td>
            <td>${escHtml(c.gurdianName)}</td>
            <td>${escHtml(c.mobileNo)}</td>
            <td>${escHtml(c.address)}</td>
        </tr>
    `).join('');

    $$('.customer-row', tbody).forEach(row => {
        row.addEventListener('click', async () => {
            const customerId = row.dataset.id;
            if (!customerId) return;
            try {
                await loadCustomerDetailsById(customerId);
            } catch (err) {
                console.error('Failed to load customer details from group row:', err);
                showToast('Unable to load customer details. Please try again.', 'error');
            }
        });
    });
}

async function fetchCustomerDetails(customerId) {
    const res = await fetch(`${BASE_URL}/customer?customerId=${encodeURIComponent(customerId)}`);
    if (res.status === 404) {
        throw new Error(`Customer not found: ${customerId}`);
    }
    if (!res.ok) {
        throw new Error(`Server error ${res.status}: ${res.statusText}`);
    }
    return await res.json();
}

const registrationGroupState = {
  groups: [],
  selectedGroup: null,
};

async function loadCustomerDetailsById(customerId) {
    const customer = await fetchCustomerDetails(customerId);
    renderCustomerDetails(customer);
    setViewMode('detail');
}

function renderRegistrationGroupOptions(groups) {
  const list = $('#groupList');
  if (!list) return;
  list.innerHTML = groups.map(g => `<option value="${escHtml(g.name)}"></option>`).join('');
}

function renderRegistrationGroupPreview(group) {
  const preview = $('#groupPreview');
  const previewGrid = $('#groupPreviewGrid');
  if (!preview || !previewGrid) return;

  if (!group) {
    preview.classList.add('hidden');
    previewGrid.innerHTML = '';
    return;
  }

  preview.classList.remove('hidden');
  previewGrid.innerHTML = [
    ['Group Name', group.name],
    ['Location', group.location],
    ['Installment Day', group.installmentDay],
    ['Group ID', group.id],
  ].map(([label, val]) => `
    <div class="summary-item">
      <div class="summary-item-label">${label}</div>
      <div class="summary-item-val">${escHtml(val || '—')}</div>
    </div>
  `).join('');
}

function updateRegistrationGroupSelection(value) {
  const cleaned = value.trim().toLowerCase();
  const selected = registrationGroupState.groups.find(g => g.name.toLowerCase() === cleaned) || null;
  registrationGroupState.selectedGroup = selected;
  renderRegistrationGroupPreview(selected);
}

async function loadRegistrationGroups() {
  const input = $('#f_group');
  const selectedValue = input?.value?.trim() || '';

  try {
    const res = await fetch(`${BASE_URL}/group`);
    if (!res.ok) throw new Error(`Unable to load groups (${res.status})`);
    const payload = await res.json();
    const groups = resolveGroupsArray(payload).map(normalizeGroupRecord);
    registrationGroupState.groups = groups;
    renderRegistrationGroupOptions(groups);

    if (selectedValue) {
      updateRegistrationGroupSelection(selectedValue);
    }
  } catch (err) {
    console.error('Failed to load registration groups:', err);
    registrationGroupState.groups = [];
    renderRegistrationGroupOptions([]);
    renderRegistrationGroupPreview(null);
  }
}

function initRegistrationGroupField() {
  const input = $('#f_group');
  if (!input) return;

  input.addEventListener('input', () => {
    updateRegistrationGroupSelection(input.value);
  });
  input.addEventListener('blur', () => {
    updateRegistrationGroupSelection(input.value);
  });
}

/* ===== REGISTRATION FORM ===================================== */
const formState = {
  currentStep: 1,
  data: {},
  submitting: false,
};

/* --- Validation Rules --- */
const validators = {
  name: v => v.trim().length >= 2 ? null : 'Full name is required.',
  guardianName: v => v.trim().length >= 2 ? null : 'Guardian name is required.',
  mobileNo: v => /^\d{10}$/.test(v.trim()) ? null : 'Enter a valid 10-digit mobile number.',
  gender: v => v ? null : 'Please select a gender.',
  age: v => {
    const n = parseInt(v);
    if (isNaN(n)) return 'Age is required.';
    if (n < 18) return 'Customer must be at least 18 years old.';
    if (n > 100) return 'Age cannot exceed 100.';
    return null;
  },
  address: v => v.trim().length >= 5 ? null : 'Address is required.',
  aadharNo: v => /^\d{12}$/.test(v.trim()) ? null : 'Aadhar must be exactly 12 digits.',
  panNo: v => {
    // Return null if empty (making it optional), otherwise enforce format
    if (!v || v.trim() === '') return null;
    return /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(v.trim().toUpperCase()) ? null : 'Invalid PAN format (e.g. ABCDE1234F).';
  },
  // aadharDoc: v => v ? null : 'Aadhaar document is required.', 
   customerId: v => v.trim().length >= 2 ? null : 'Customer ID is required.',
  group: v => {
    const cleaned = v.trim();
    if (!cleaned) return 'Please select a group.';
    const match = registrationGroupState.groups.find(g => g.name.toLowerCase() === cleaned.toLowerCase());
    return match ? null : 'Select a valid group from the dropdown.';
  },
};

/* Step field map */
const stepFields = {
  1: ['name', 'guardianName', 'mobileNo', 'gender', 'age'],
  2: ['address', 'aadharNo', 'panNo', 'aadharDoc'],
  3: ['customerId', 'group'],
};

/* Input IDs */
const fieldMap = {
  name: 'f_name',
  guardianName: 'f_guardian',
  mobileNo: 'f_mobile',
  gender: 'f_gender',
  age: 'f_age',
  address: 'f_address',
  aadharNo: 'f_aadhar',
  panNo: 'f_pan',
  aadharDoc: 'f_aadhar_doc',
  customerId: 'f_custId',
  group: 'f_group',
};

function getFieldValue(key) {
  const el = $(`#${fieldMap[key]}`);
  if (!el) return '';
  if (el.type === 'file') {
    return el.files && el.files.length > 0 ? el.files[0] : null;
  }
  const v = el.value;
  return el.classList.contains('uppercase') ? v.toUpperCase() : v;
}

function setFieldError(key, msg) {
  const errEl = $(`#err_${key === 'guardianName' ? 'guardian' : key === 'mobileNo' ? 'mobile' :
    key === 'aadharNo' ? 'aadhar' : key === 'panNo' ? 'pan' : key === 'customerId' ? 'custId' : key}`);
  if (!errEl) return;
  errEl.textContent = msg || '';

  const inputId = fieldMap[key];
  const input = inputId ? $(`#${inputId}`) : null;
  if (input) {
    const wrappers = input.closest('.input-prefix-wrap');
    if (wrappers) {
      wrappers.classList.toggle('error', !!msg);
    } else {
      input.classList.toggle('error', !!msg);
    }
  }
}

function clearStepErrors(step) {
  stepFields[step].forEach(key => setFieldError(key, ''));
}

function validateStep(step) {
  let valid = true;
  clearStepErrors(step);
  stepFields[step].forEach(key => {
    const val = getFieldValue(key);
    const fn = validators[key];
    if (fn) {
      const err = fn(val);
      if (err) { setFieldError(key, err); valid = false; }
    }
  });
  return valid;
}

function collectStepData(step) {
  stepFields[step].forEach(key => {
    const value = getFieldValue(key);
    if (key === 'group') {
      formState.data.group = value;
      const selected = registrationGroupState.groups.find(g => g.name.toLowerCase() === value.trim().toLowerCase());
      formState.data.groupId = selected ? selected.id : null;
      formState.data.groupLocation = selected?.location || '';
      formState.data.groupInstallmentDay = selected?.installmentDay || '';
    } else {
      formState.data[key] = value;
    }
  });
}

/* Stepper UI */
function updateStepper(current) {
  $$('.step').forEach(s => {
    const n = parseInt(s.dataset.step);
    s.classList.remove('active', 'completed');
    if (n < current) s.classList.add('completed');
    else if (n === current) s.classList.add('active');
  });

  $$('.step-line').forEach((line, i) => {
    line.classList.toggle('completed', i + 1 < current);
  });

  const label = $('#stepLabel');
  if (label) label.textContent = `Step ${current} of 3`;
}

function goToStep(n) {
  $$('.form-step').forEach(s => s.classList.remove('active'));
  $(`#formStep${n}`)?.classList.add('active');
  formState.currentStep = n;
  updateStepper(n);

  if (n === 3) buildSummary();
}

/* Summary preview */
function buildSummary() {
  const grid = $('#summaryGrid');
  if (!grid) return;
  const d = formState.data;

  const items = [
    ['Name', d.name],
    ['Guardian', d.guardianName],
    ['Mobile', '+91 ' + d.mobileNo],
    ['Gender', d.gender],
    ['Age', d.age],
    ['Address', d.address],
    ['Aadhar', d.aadharNo],
    ['PAN', d.panNo],
    ['Customer ID', d.customerId],
    ['Group', d.group || '—'],
  ];

  if (d.groupLocation) {
    items.push(['Group Location', d.groupLocation]);
  }
  if (d.groupInstallmentDay) {
    items.push(['Installment Day', d.groupInstallmentDay]);
  }

  grid.innerHTML = items.map(([label, val]) => `
    <div class="summary-item">
      <div class="summary-item-label">${label}</div>
      <div class="summary-item-val">${val || '—'}</div>
    </div>
  `).join('');
}

/* Uppercase live input */
function initUppercaseInputs() {
  $$('.uppercase').forEach(el => {
    el.addEventListener('input', () => {
      const pos = el.selectionStart;
      el.value = el.value.toUpperCase();
      try { el.setSelectionRange(pos, pos); } catch {}
    });
  });
}

/* Numeric-only inputs */
function initNumericInputs() {
  [['f_mobile', 10], ['f_aadhar', 12]].forEach(([id, max]) => {
    const el = $(`#${id}`);
    if (!el) return;
    el.addEventListener('input', () => {
      el.value = el.value.replace(/\D/g, '').slice(0, max);
    });
  });
}

/* Step navigation */
function initStepNavigation() {
  $('#step1Next')?.addEventListener('click', () => {
    if (!validateStep(1)) return;
    collectStepData(1);
    goToStep(2);
  });

  $('#step2Back')?.addEventListener('click', () => goToStep(1));
  $('#step2Next')?.addEventListener('click', async () => {
    if (!validateStep(2)) return;
    collectStepData(2);
    goToStep(3);
    await loadRegistrationGroups();
  });

  $('#step3Back')?.addEventListener('click', () => goToStep(2));
}

/* Submit */
// async function submitRegistration() {
//   if (formState.submitting) return;
//   collectStepData(3);
//   if (!validateStep(3)) return;

//   const payload = {
//     name: formState.data.name,
//     gurdianName: formState.data.guardianName,
//     mobileNo: formState.data.mobileNo,
//     gender: formState.data.gender,
//     age: parseInt(formState.data.age),
//     address: formState.data.address,
//     customerId: formState.data.customerId,
//     aadharNo: formState.data.aadharNo,
//     panNo: formState.data.panNo,
//     groupId: formState.data.groupId,
//   };

//   const btn = $('#submitBtn');
//   const btnText = $('#submitBtnText');
//   const spinner = $('#submitSpinner');

//   formState.submitting = true;
//   btn.disabled = true;
//   btnText.textContent = 'Registering...';
//   spinner.classList.remove('hidden');

//   const toast = $('#formToast');
//   toast.className = 'form-toast hidden';

//   try {
//     const res = await fetch(`${BASE_URL}/customer/add`, {
//       method: 'POST',
//       headers: { 'Content-Type': 'application/json' },
//       body: JSON.stringify(payload),
//     });

//     if (res.status === 201 || res.status === 204 || res.ok) {
//       const id = payload.customerId;
//       const name = payload.name;
//       resetRegistrationForm();
//       showSuccessModal(id, name);
//       showToast(`Customer ${name} registered successfully!`, 'success');
//     } else {
//       let errMsg = `Error ${res.status}: `;
//       try {
//         const body = await res.json();
//         errMsg += body.message || body.error || JSON.stringify(body);
//       } catch {
//         errMsg += res.statusText || 'Registration failed.';
//       }
//       toast.className = 'form-toast error';
//       toast.textContent = errMsg;
//     }
//   } catch (err) {
//     toast.className = 'form-toast error';
//     toast.textContent = 'Unable to reach API server. Please check your connection.';
//     console.error('Registration error:', err);
//   } finally {
//     formState.submitting = false;
//     btn.disabled = false;
//     btnText.textContent = 'Register Customer';
//     spinner.classList.add('hidden');
//   }
// }

async function submitRegistration() {
  if (formState.submitting) return;
  collectStepData(3);
  if (!validateStep(3)) return;

  // 1. Build the Customer DTO 
  const payload = {
    name: formState.data.name,
    gurdianName: formState.data.guardianName,
    mobileNo: formState.data.mobileNo,
    gender: formState.data.gender,
    age: parseInt(formState.data.age),
    address: formState.data.address,
    customerId: formState.data.customerId,
    aadharNo: formState.data.aadharNo,
    panNo: formState.data.panNo || null, // Handle optional PAN cleanly
    groupId: formState.data.groupId,
  };

  const btn = $('#submitBtn');
  const btnText = $('#submitBtnText');
  const spinner = $('#submitSpinner');

  formState.submitting = true;
  btn.disabled = true;
  btnText.textContent = 'Registering...';
  spinner.classList.remove('hidden');

  const toast = $('#formToast');
  toast.className = 'form-toast hidden';

  // 2. Construct FormData for multipart submission
  const formData = new FormData();
  
  // Append DTO as a JSON Blob (standard Spring Boot @RequestPart approach)
  formData.append(
    'customer', 
    new Blob([JSON.stringify(payload)], { type: 'application/json' })
  );

  // Append the uploaded file
  if (formState.data.aadharDoc) {
    formData.append('files', formState.data.aadharDoc);
  }

  try {
    const res = await fetch(`${BASE_URL}/customer/add`, {
      method: 'POST',
      // Note: No Content-Type header explicitly declared; browser handles boundary logic
      body: formData, 
    });

    if (res.status === 201 || res.status === 204 || res.ok) {
      const id = payload.customerId;
      const name = payload.name;
      resetRegistrationForm();
      showSuccessModal(id, name);
      showToast(`Customer ${name} registered successfully!`, 'success');
    } else {
      let errMsg = `Error ${res.status}: `;
      try {
        const body = await res.json();
        errMsg += body.message || body.error || JSON.stringify(body);
      } catch {
        errMsg += res.statusText || 'Registration failed.';
      }
      toast.className = 'form-toast error';
      toast.textContent = errMsg;
    }
  } catch (err) {
    toast.className = 'form-toast error';
    toast.textContent = 'Unable to reach API server. Please check your connection.';
    console.error('Registration error:', err);
  } finally {
    formState.submitting = false;
    btn.disabled = false;
    btnText.textContent = 'Register Customer';
    spinner.classList.add('hidden');
  }
}

function resetRegistrationForm() {
  $$('#formStep1 input, #formStep1 select, #formStep2 input, #formStep2 textarea, #formStep3 input')
    .forEach(el => { el.value = ''; el.classList.remove('error'); });
  $$('.field-error').forEach(el => el.textContent = '');
  $$('.input-prefix-wrap').forEach(el => el.classList.remove('error'));
  formState.data = {};
  formState.submitting = false;
  registrationGroupState.groups = [];
  registrationGroupState.selectedGroup = null;
  renderRegistrationGroupPreview(null);
  goToStep(1);
}

function initSubmit() {
  $('#submitBtn')?.addEventListener('click', submitRegistration);
}

/* ===== SEARCH MODULE (BY ID) ================================= */
let searchInFlight = false;

function setSearchState(state, msg) {
  $('#searchEmptyState')?.classList.add('hidden');
  $('#searchLoading')?.classList.add('hidden');
  $('#searchError')?.classList.add('hidden');

  if (state === 'empty') $('#searchEmptyState')?.classList.remove('hidden');
  else if (state === 'loading') $('#searchLoading')?.classList.remove('hidden');
  else if (state === 'error') {
    const errEl = $('#searchError');
    if (errEl) errEl.classList.remove('hidden');
    if (msg) {
      const msgEl = $('#searchErrorMsg');
      if (msgEl) msgEl.textContent = msg;
    }
  }
}

async function doSearch() {
  if (searchInFlight) return;
  const input = $('#searchInput');
  const rawId = input?.value?.trim().toUpperCase();

  if (!rawId) {
    showToast('Please enter a Customer ID.', 'error');
    return;
  }

  const btn = $('#searchBtn');
  const btnText = $('#searchBtnText');
  const spinner = $('#searchSpinner');

  searchInFlight = true;
  btn.disabled = true;
  btnText.textContent = 'Searching...';
  spinner.classList.remove('hidden');
  setSearchState('loading');

  try {
      const data = await fetchCustomerDetails(rawId);
      renderCustomerDetails(data);
      
      // Switch to Full Page Detail View explicitly on success
      setViewMode('detail');
      
      // Reset search input logic state to ready for next return
      setSearchState('empty');
      input.value = '';

    } catch (err) {
      if (err.message?.includes('Customer not found')) {
        setSearchState('error', `No customer found for "${rawId}".`);
      } else {
        setSearchState('error', 'Unable to reach customer API. Please check your connection.');
      }
  } finally {
    searchInFlight = false;
    btn.disabled = false;
    btnText.textContent = 'Search';
    spinner.classList.add('hidden');
  }
}

function initSearch() {
  $('#searchBtn')?.addEventListener('click', doSearch);
  $('#searchInput')?.addEventListener('keydown', e => {
    if (e.key === 'Enter') doSearch();
  });
}

/* ===== RENDER CUSTOMER DETAILS ================================ */
function renderCustomerDetails(c) {
  const container = $('#customerDetails');
  if (!container) return;

  const joinDate = c.accountCreationDate ? fmtDate(c.accountCreationDate) : '—';
  const initStr = initials(c.name || '');

  const detailFields = [
    { label: 'Mobile', value: '+91 ' + (c.mobileNo || '—') },
    { label: 'Age', value: c.age ? c.age + ' yrs' : '—' },
    { label: 'Address', value: c.address || '—' },
    { label: 'Aadhar No', value: c.aadharNo ? maskAadhar(c.aadharNo) : '—' },
    { label: 'PAN No', value: c.panNo || '—' },
    { label: 'Guardian', value: c.gurdianName || '—' },
  ];

  const loansHtml = buildLoansHtml(c.loans || []);

  container.innerHTML = `
    <div class="cust-profile-card">
      <div class="cust-avatar-large">${initStr}</div>
      <div class="cust-profile-info">
        <div class="cust-name">${escHtml(c.name || '—')}</div>
        <div class="cust-id-tag">${escHtml(c.customerId || '—')}</div>
        <div class="cust-join-date">Joined: ${joinDate}</div>
      </div>
      <div class="cust-gender-badge">${escHtml(c.gender || '')}</div>
    </div>

    <div class="details-grid-section">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; gap: 10px; flex-wrap: wrap;">
        <div class="details-section-title" style="margin-bottom: 0;">Personal Information</div>
        <div style="display: flex; gap: 10px; flex-wrap: wrap; align-items: center;">
          <button class="btn btn-ghost btn-small view-doc-btn" data-cust-id="${escHtml(c.customerId)}">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>
            View Aadhaar
          </button>
          <button class="btn btn-ghost btn-small export-customer-pdf-btn" data-cust-id="${escHtml(c.customerId)}" type="button">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 3v12"/><path d="M8 11l4 4 4-4"/><path d="M5 19h14"/></svg>
            <span class="export-pdf-text">Export to PDF</span>
            <span class="btn-spinner hidden"></span>
          </button>
        </div>
      </div>
      <div class="details-grid">
        ${detailFields.map(f => `
          <div class="detail-item">
            <span class="detail-item-label">${f.label}</span>
            <span class="detail-item-val">${escHtml(f.value)}</span>
          </div>
        `).join('')}
      </div>
    </div>
  <div class="details-grid-section">
  <div class="details-section-title">Group Information</div>
  <div class="details-grid">
    <div class="detail-item">
      <span class="detail-item-label">Group</span>
      <span class="detail-item-val">${escHtml(c.group?.name || '—')}</span>
    </div>
    <div class="detail-item">
      <span class="detail-item-label">Location</span>
      <span class="detail-item-val">${escHtml(c.group?.location || '—')}</span>
    </div>
    <div class="detail-item">
      <span class="detail-item-label">Collection Day</span>
      <span class="detail-item-val">${escHtml(c.group?.installmentDay || '—')}</span>
    </div>
  </div>
</div>

    <div class="loans-section" id="loansSection">
      <div class="loans-title">Loan History (${(c.loans || []).length} loan${(c.loans || []).length !== 1 ? 's' : ''})</div>
      ${loansHtml}
    </div>
  `;

  container.classList.remove('hidden');

  // Attach loan click handlers
  $$('.loan-card', container).forEach(card => {
    card.addEventListener('click', () => toggleLoanEmi(card));
  });

  const docBtn = container.querySelector('.view-doc-btn');
  if (docBtn) {
    docBtn.addEventListener('click', (e) => {
      viewCustomerDocument(e.currentTarget.dataset.custId, e.currentTarget);
    });
  }

  const exportBtn = container.querySelector('.export-customer-pdf-btn');
  if (exportBtn) {
    exportBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const custId = e.currentTarget.dataset.custId;
      await exportCustomerFullProfilePdf(c, custId, exportBtn);
    });
  }
}

function maskAadhar(n) {
  const s = String(n);
  const part1 = s.slice(0, 4);
  const part2 = s.slice(4, 8);
  const part3 = s.slice(8, 12);
  return part1 + ' ' + part2 + ' ' + part3;
}

function fmtDateTimeDash(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d)) return iso;
  const day = String(d.getDate()).padStart(2, '0');
  const month = d.toLocaleString('en-IN', { month: 'short' });
  const year = d.getFullYear();
  const time = d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
  return `${day}-${month}-${year} ${time}`;
}

function setExportPdfButtonLoading(btn, loading) {
  if (!btn) return;
  btn.disabled = !!loading;
  const spinner = btn.querySelector('.btn-spinner');
  const text = btn.querySelector('.export-pdf-text');
  if (spinner) spinner.classList.toggle('hidden', !loading);
  if (text) text.textContent = loading ? 'Exporting...' : 'Export to PDF';
}

async function fetchLoanInstallmentsForLoan(loanId) {
  if (!loanId) return [];
  try {
    const res = await fetch(`${BASE_URL}/loan/installment?loanId=${encodeURIComponent(loanId)}`);
    if (!res.ok) throw new Error(`Installments request failed (${res.status})`);
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch (err) {
    console.error('Failed to fetch loan installments:', err);
    return [];
  }
}

async function fetchCustomerDocumentBase64(customerId) {
  if (!customerId) return null;
  try {
    const res = await fetch(`${BASE_URL}/download/customer/${encodeURIComponent(customerId)}`);
    if (!res.ok) throw new Error(`Document fetch failed (${res.status})`);
    const data = await res.json();
    return data.documentContent || null;
  } catch (err) {
    console.error('Failed to fetch customer document:', err);
    return null;
  }
}

function base64ToUint8Array(base64Data) {
  if (!base64Data) return null;
  const base64String = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
  const binaryString = atob(base64String);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i += 1) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

// async function generateCustomerReportBytes(customer, loan, installments, loanIsActive) {
//   const { jsPDF } = window.jspdf;
//   const doc = new jsPDF();
//   const generatedOn = new Date().toLocaleString('en-IN', {
//     day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true
//   });

//   doc.setFont('helvetica', 'bold');
//   doc.setFontSize(16);
//   doc.text('Customer Full Profile Report', 14, 20);
//   doc.setFont('helvetica', 'normal');
//   doc.setFontSize(10);
//   doc.text(`Generated On: ${generatedOn}`, 14, 28);

//   const personalRows = [
//     ['Name', customer.name || '—'],
//     ['Guardian', customer.gurdianName || '—'],
//     ['Mobile', customer.mobileNo ? '+91 ' + customer.mobileNo : '—'],
//     ['Address', customer.address || '—'],
//     ['Customer ID', customer.customerId || '—'],
//     ['PAN', customer.panNo || '—'],
//     ['Account Created', customer.accountCreationDate ? fmtDate(customer.accountCreationDate) : '—'],
//   ];

//   doc.autoTable({
//     startY: 36,
//     theme: 'grid',
//     head: [['Personal Information', 'Value']],
//     body: personalRows,
//     styles: { fontSize: 10 },
//     headStyles: { fillColor: [0, 41, 112], textColor: 255, fontStyle: 'bold' },
//     columnStyles: { 0: { cellWidth: 55 }, 1: { cellWidth: 125 } },
//     margin: { left: 14, right: 14 }
//   });

//   const groupStartY = doc.lastAutoTable.finalY + 10;
//   const groupRows = [
//     ['Group Name', customer.group?.name || '—'],
//     ['Location', customer.group?.location || '—'],
//     ['Installment Day', customer.group?.installmentDay || '—'],
//   ];

//   doc.autoTable({
//     startY: groupStartY,
//     theme: 'grid',
//     head: [['Group Information', 'Value']],
//     body: groupRows,
//     styles: { fontSize: 10 },
//     headStyles: { fillColor: [0, 41, 112], textColor: 255, fontStyle: 'bold' },
//     columnStyles: { 0: { cellWidth: 55 }, 1: { cellWidth: 125 } },
//     margin: { left: 14, right: 14 }
//   });

//   const loanStartY = doc.lastAutoTable.finalY + 10;
//   const remainingAmount = loan ? ((loan.totalPayable || 0) - (loan.amountPaid || 0)) : 0;
//   const loanRows = [
//     ['Loan Amount', loan ? fmt(loan.amount || 0) : '—'],
//     ['Total Payable', loan ? fmt(loan.totalPayable || 0) : '—'],
//     ['Amount Paid', loan ? fmt(loan.amountPaid || 0) : '—'],
//     ['Remaining Amount', loan ? fmt(remainingAmount) : '—'],
//     // ['Interest Rate', loan ? (loan.interestRate ?? loan.rateOfInterest ?? '—') : '—'],
//   ];

//   doc.autoTable({
//     startY: loanStartY,
//     theme: 'grid',
//     head: [['Loan Overview', 'Value']],
//     body: loanRows,
//     styles: { fontSize: 10 },
//     headStyles: { fillColor: [0, 41, 112], textColor: 255, fontStyle: 'bold' },
//     columnStyles: { 0: { cellWidth: 55 }, 1: { cellWidth: 125 } },
//     margin: { left: 14, right: 14 }
//   });

//   const installmentStartY = doc.lastAutoTable.finalY + 10;
//   if (loanIsActive && installments && installments.length > 0) {
//     const installmentRows = installments.map(inst => [
//       inst.id || '—',
//       fmt(inst.amount || 0),
//       fmtDateTimeDash(inst.dateTime)
//     ]);

//     doc.autoTable({
//       startY: installmentStartY,
//       theme: 'striped',
//       head: [['Installment ID', 'Amount', 'Date & Time']],
//       body: installmentRows,
//       styles: { fontSize: 10 },
//       headStyles: { fillColor: [0, 41, 112], textColor: 255, fontStyle: 'bold' },
//       columnStyles: { 0: { cellWidth: 35 }, 1: { cellWidth: 45 }, 2: { cellWidth: 95 } },
//       margin: { left: 14, right: 14 }
//     });
//   } else {
//     doc.setFont('helvetica', 'bold');
//     doc.setFontSize(11);
//     doc.text('Loan Completed - No Active Installments.', 14, installmentStartY);
//   }

//   return doc.output('arraybuffer');
// }
async function generateCustomerReportBytes(customer, loan, installments, loanIsActive) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();

  // Helper for Number Formatting (Fixes the jsPDF '¹' issue by using 'Rs.' instead of '₹')
  const formatCurrency = (amount) => {
    const formattedNum = new Intl.NumberFormat('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(amount || 0);
    return `Rs. ${formattedNum}`;
  };

  // --- Professional Header Layout ---
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(33, 37, 41); // Professional dark slate
  // Centered Title
  doc.text('Customer Full Profile Report', 105, 20, { align: 'center' });
  
  // Separator Line
  doc.setDrawColor(200, 200, 200);
  doc.setLineWidth(0.5);
  doc.line(14, 25, 196, 25);

  const generatedOn = new Date().toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric', 
    hour: '2-digit', minute: '2-digit', hour12: true
  });
  
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 100, 100);
  // Right-aligned timestamp
  doc.text(`Generated On: ${generatedOn}`, 196, 31, { align: 'right' });

  // --- Common Table Styles ---
  const commonStyles = { fontSize: 10, cellPadding: 4, textColor: [40, 40, 40] };
  const commonHeadStyles = { fillColor: [41, 128, 185], textColor: 255, fontStyle: 'bold' };

  // --- Personal Information Table ---
  const personalRows = [
    ['Name', customer.name || '—'],
    ['Guardian', customer.gurdianName || '—'],
    ['Mobile', customer.mobileNo ? '+91 ' + customer.mobileNo : '—'],
    ['Address', customer.address || '—'],
    ['Customer ID', customer.customerId || '—'],
    ['PAN', customer.panNo || '—'],
    ['Aadhaar Number', customer.aadharNo || '—'], 
    ['Account Created', customer.accountCreationDate ? fmtDate(customer.accountCreationDate) : '—'],
  ];

  doc.autoTable({
    startY: 36,
    theme: 'grid',
    head: [['Personal Information', 'Details']],
    body: personalRows,
    styles: commonStyles,
    headStyles: commonHeadStyles,
    columnStyles: { 
      0: { cellWidth: 60, fontStyle: 'bold', fillColor: [248, 249, 250] }, 
      1: { cellWidth: 122 } 
    },
    margin: { left: 14, right: 14 }
  });

  // --- Group Information Table ---
  const groupStartY = doc.lastAutoTable.finalY + 8;
  const groupRows = [
    ['Group Name', customer.group?.name || '—'],
    ['Location', customer.group?.location || '—'],
    ['Installment Day', customer.group?.installmentDay || '—'],
  ];

  doc.autoTable({
    startY: groupStartY,
    theme: 'grid',
    head: [['Group Information', 'Details']],
    body: groupRows,
    styles: commonStyles,
    headStyles: commonHeadStyles,
    columnStyles: { 
      0: { cellWidth: 60, fontStyle: 'bold', fillColor: [248, 249, 250] }, 
      1: { cellWidth: 122 } 
    },
    margin: { left: 14, right: 14 }
  });

  // --- Loan Overview Table ---
  const loanStartY = doc.lastAutoTable.finalY + 8;
  const remainingAmount = loan ? ((loan.totalPayable || 0) - (loan.amountPaid || 0)) : 0;
  
  const loanRows = [
    ['Loan Amount', loan ? formatCurrency(loan.amount) : '—'],
    ['Total Payable', loan ? formatCurrency(loan.totalPayable) : '—'],
    ['Amount Paid', loan ? formatCurrency(loan.amountPaid) : '—'],
    ['Remaining Amount', loan ? formatCurrency(remainingAmount) : '—'],
  ];

  doc.autoTable({
    startY: loanStartY,
    theme: 'grid',
    head: [['Loan Overview', 'Amount']],
    body: loanRows,
    styles: commonStyles,
    headStyles: { ...commonHeadStyles, halign: 'left' },
    columnStyles: { 
      0: { cellWidth: 60, fontStyle: 'bold', fillColor: [248, 249, 250] }, 
      1: { cellWidth: 122, halign: 'right' } // Perfectly right-aligned amounts
    },
    margin: { left: 14, right: 14 }
  });

  // --- Installments Table ---
  const installmentStartY = doc.lastAutoTable.finalY + 12;
  
  if (loanIsActive && installments && installments.length > 0) {
    const installmentRows = installments.map((inst, index) => [
      (index + 1).toString(),
      formatCurrency(inst.amount),
      fmtDateTimeDash(inst.dateTime)
    ]);

    // Section Sub-header
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(33, 37, 41);
    doc.text('Recent Installments', 14, installmentStartY);

    doc.autoTable({
      startY: installmentStartY + 4,
      theme: 'striped',
      head: [['Sl No.', 'Installment Amount', 'Date & Time']],
      body: installmentRows,
      styles: commonStyles,
      headStyles: commonHeadStyles,
      columnStyles: { 
        0: { cellWidth: 30, halign: 'center' },
        1: { cellWidth: 65, halign: 'right' },  
        2: { cellWidth: 87, halign: 'center' } 
      },
      margin: { left: 14, right: 14 }
    });
  } else {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(11);
    doc.setTextColor(40, 167, 69); // Success Green
    doc.text('Loan Completed - No Active Installments.', 14, installmentStartY + 5);
  }

  return doc.output('arraybuffer');
}

async function mergeReportWithDocument(reportArrayBuffer, documentBase64) {
  try {
    const { PDFDocument } = PDFLib;
    const reportPdf = await PDFDocument.load(reportArrayBuffer);
    const mergePdfBytes = base64ToUint8Array(documentBase64);
    if (!mergePdfBytes) throw new Error('Document data is invalid.');
    const externalPdf = await PDFDocument.load(mergePdfBytes);

    const mergedPdf = await PDFDocument.create();
    const reportPages = await mergedPdf.copyPages(reportPdf, reportPdf.getPageIndices());
    reportPages.forEach(page => mergedPdf.addPage(page));
    const externalPages = await mergedPdf.copyPages(externalPdf, externalPdf.getPageIndices());
    externalPages.forEach(page => mergedPdf.addPage(page));

    return await mergedPdf.save();
  } catch (err) {
    console.error('Failed to merge PDFs:', err);
    throw err;
  }
}

function downloadPdfFile(fileName, bytes) {
  const blob = new Blob([bytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

async function exportCustomerFullProfilePdf(customer, customerId, btn) {
  if (!customerId || !customer) return;
  setExportPdfButtonLoading(btn, true);

  try {
    const loan = (customer.loans || []).find(l => l.active === true) || (customer.loans || [])[0] || null;
    const loanIsActive = loan?.active === true;
    const installments = loanIsActive ? await fetchLoanInstallmentsForLoan(loan.id) : [];
    const documentBase64 = await fetchCustomerDocumentBase64(customerId);
    const reportBytes = await generateCustomerReportBytes(customer, loan, installments, loanIsActive);

    let finalPdfBytes = reportBytes;
    if (documentBase64) {
      finalPdfBytes = await mergeReportWithDocument(reportBytes, documentBase64);
    }

    const safeName = (customer.name || 'customer').replace(/[^a-zA-Z0-9-_ ]/g, '').replace(/\s+/g, '_');
    const fileName = `${safeName}_${customerId}_FullReport.pdf`;
    downloadPdfFile(fileName, finalPdfBytes);
    showToast('Customer PDF exported successfully.', 'success');
  } catch (err) {
    console.error('Customer export PDF error:', err);
    showToast('Failed to export customer PDF.', 'error');
  } finally {
    setExportPdfButtonLoading(btn, false);
  }
}

function buildLoansHtml(loans) {
  if (!loans.length) {
    return `<div class="no-loans">No loans associated with this customer.</div>`;
  }

  return loans.map(loan => {
    const isCompleted = loan.active === false;
    const statusClass = isCompleted ? 'completed' : 'active';
    const chipClass = isCompleted ? 'chip-completed' : 'chip-active';
    const chipText = isCompleted ? 'COMPLETED' : 'ACTIVE';

    return `
      <div class="loan-card ${statusClass}" data-loan-id="${escHtml(String(loan.id))}" data-loaded="false">
        <div class="loan-header">
          <div class="loan-id-group">
            <span class="loan-id">${escHtml(String(loan.id))}</span>
            <span class="loan-status-chip ${chipClass}">${chipText}</span>
          </div>
          <div class="loan-amount-group">
            <div class="loan-amount">${fmt(loan.amount)}</div>
            <div class="loan-amount-label">Principal</div>
          </div>
        </div>
        <div class="loan-meta-bar">
          <div class="loan-meta-item">
            <div class="loan-meta-label">Total Payable</div>
            <div class="loan-meta-val">${fmt(loan.totalPayable)}</div>
          </div>
          <div class="loan-meta-item">
            <div class="loan-meta-label">Paid</div>
            <div class="loan-meta-val">${fmt(loan.amountPaid)}</div>
          </div>
          <div class="loan-meta-item">
            <div class="loan-meta-label">Remaining</div>
            <div class="loan-meta-val">${fmt(loan.totalPayable - loan.amountPaid)}</div>
          </div>
          <div class="loan-meta-item">
            <div class="loan-meta-label">Installments</div>
            <div class="loan-meta-val">${loan.noOfInstallment}</div>
          </div>
          <div class="loan-meta-item">
            <div class="loan-meta-label">EMI</div>
            <div class="loan-meta-val">${fmt(loan.installmentAmount)}</div>
          </div>
          
          <div class="loan-meta-item">
            <div class="loan-meta-label">Sanction Date</div>
            <div class="loan-meta-val">${fmtDate(loan.dateOfSanction)}</div>
          </div>
        
        </div>
        <div class="loan-expand-indicator">
          <svg class="expand-arrow" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"/></svg>
          View EMI Records
        </div>
        <div class="emi-panel" id="emi-${escHtml(String(loan.id))}">
          <div class="emi-loading hidden">
            <div class="emi-spinner"></div>
            Loading EMI records...
          </div>
          <div class="emi-error hidden"></div>
          <div class="emi-content"></div>
        </div>
      </div>
    `;
  }).join('');
}

/* ===== EMI TOGGLE & LOAD ===================================== */
function toggleLoanEmi(card) {
  const loanId = card.dataset.loanId;
  const panel = $(`#emi-${loanId}`, card.closest('.customer-details') || document);

  if (!panel) return;

  const isOpen = panel.classList.contains('open');

  if (isOpen) {
    panel.classList.remove('open');
    card.classList.remove('expanded');
    return;
  }

  panel.classList.add('open');
  card.classList.add('expanded');

  if (card.dataset.loaded === 'true') return;
  loadEmiData(loanId, panel, card);
}

async function loadEmiData(loanId, panel, card) {
  const loadingEl = $('.emi-loading', panel);
  const errorEl = $('.emi-error', panel);
  const contentEl = $('.emi-content', panel);

  loadingEl.classList.remove('hidden');
  errorEl.classList.add('hidden');
  contentEl.innerHTML = '';

  try {
    const res = await fetch(`${BASE_URL}/loan/installment?loanId=${encodeURIComponent(loanId)}`);

    if (!res.ok) {
      throw new Error(`Server error ${res.status}`);
    }

    const emis = await res.json();

    loadingEl.classList.add('hidden');

    if (!Array.isArray(emis) || emis.length === 0) {
      contentEl.innerHTML = `<div class="emi-empty">No EMI records found for this loan.</div>`;
      card.dataset.loaded = 'true';
      return;
    }

    contentEl.innerHTML = buildEmiTableHtml(emis);
    card.dataset.loaded = 'true';
  } catch (err) {
    loadingEl.classList.add('hidden');
    errorEl.classList.remove('hidden');
    errorEl.textContent = 'Failed to load EMI records. ' + (err.message || '');
    console.error('EMI load error:', err);
    // Allow retry on next open
    card.dataset.loaded = 'false';
  }
}

function buildEmiTableHtml(emis) {
  const rows = emis.map((emi, i) => `
    <tr>
      <td class="emi-sno">${i + 1}</td>
      <td class="emi-amount-val">${fmt(emi.amount)}</td>
      <td>${fmtDateTime(emi.dateTime)}</td>
    </tr>
  `).join('');

  return `
    <div class="emi-list-title">EMI Payment Records (${emis.length})</div>
    <div class="emi-table-wrap">
      <table class="emi-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Amount (INR)</th>
            <th>Date &amp; Time</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  `;
}

/* ===== SECURITY UTILITY ===================================== */
function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* ===== GROUP MODULE ========================================== */
const GROUP_WEEK_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const GROUP_LIST_ENDPOINTS = ['/group', '/group'];

const groupState = {
  activeTab: 'create',
  groups: [],
  selectedGroupId: null,
  listEndpointInUse: null,
  listLoading: false,
  createSubmitting: false,
  updateSubmitting: false,
};

function normalizeGroupDay(day) {
  if (!day) return '';
  const lower = String(day).toLowerCase();
  const match = GROUP_WEEK_DAYS.find(d => d.toLowerCase() === lower);
  return match || day;
}

function getGroupFieldMap(mode) {
  if (mode === 'edit') {
    return {
      name: { input: '#grp_edit_name', err: '#grp_edit_err_name' },
      location: { input: '#grp_edit_location', err: '#grp_edit_err_location' },
      installmentDay: { input: '#grp_edit_installmentDay', err: '#grp_edit_err_installmentDay' },
    };
  }
  return {
    name: { input: '#grp_name', err: '#grp_err_name' },
    location: { input: '#grp_location', err: '#grp_err_location' },
    installmentDay: { input: '#grp_installmentDay', err: '#grp_err_installmentDay' },
  };
}

function setGroupFieldError(mode, key, msg) {
  const map = getGroupFieldMap(mode);
  const target = map[key];
  if (!target) return;
  const input = $(target.input);
  const errEl = $(target.err);
  if (errEl) errEl.textContent = msg || '';
  if (input) input.classList.toggle('error', !!msg);
}

function clearGroupFieldErrors(mode) {
  const map = getGroupFieldMap(mode);
  Object.keys(map).forEach(key => setGroupFieldError(mode, key, ''));
}

function readGroupFormValues(mode) {
  if (mode === 'edit') {
    return {
      name: $('#grp_edit_name')?.value?.trim() || '',
      location: $('#grp_edit_location')?.value?.trim() || '',
      installmentDay: normalizeGroupDay($('#grp_edit_installmentDay')?.value || ''),
    };
  }
  return {
    name: $('#grp_name')?.value?.trim() || '',
    location: $('#grp_location')?.value?.trim() || '',
    installmentDay: normalizeGroupDay($('#grp_installmentDay')?.value || ''),
  };
}

function validateGroupValues(values, mode) {
  clearGroupFieldErrors(mode);
  let valid = true;

  if (!values.name || values.name.length < 3) {
    setGroupFieldError(mode, 'name', 'Name is required and must be at least 3 characters.');
    valid = false;
  }
  if (!values.location) {
    setGroupFieldError(mode, 'location', 'Location is required.');
    valid = false;
  }
  if (!values.installmentDay) {
    setGroupFieldError(mode, 'installmentDay', 'Installment day is required.');
    valid = false;
  }

  return valid;
}

function setGroupTab(tab) {
  groupState.activeTab = tab;
  $$('.group-tab').forEach(btn => {
    const active = btn.dataset.groupTab === tab;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
  });
  $$('.group-view').forEach(view => {
    view.classList.toggle('active', view.id === `group${tab === 'create' ? 'Create' : 'List'}View`);
  });

  if (tab === 'list') fetchGroups();
}

function initGroupTabs() {
  $$('.group-tab').forEach(btn => {
    btn.addEventListener('click', () => setGroupTab(btn.dataset.groupTab));
  });
}

function resetCreateGroupForm() {
  ['grp_name', 'grp_location', 'grp_installmentDay'].forEach(id => {
    const el = $(`#${id}`);
    if (el) {
      if (el.tagName === 'SELECT') el.selectedIndex = 0;
      else el.value = '';
      el.classList.remove('error');
    }
  });
  clearGroupFieldErrors('create');
}

function setCreateGroupSubmitting(on) {
  const btn = $('#grpCreateBtn');
  const txt = $('#grpCreateBtnText');
  const spinner = $('#grpCreateSpinner');
  if (btn) btn.disabled = on;
  if (txt) txt.textContent = on ? 'Creating...' : 'Create Group';
  if (spinner) spinner.classList.toggle('hidden', !on);
}

async function createGroup() {
  if (groupState.createSubmitting) return;
  const values = readGroupFormValues('create');
  if (!validateGroupValues(values, 'create')) return;

  const payload = {
    id: 0,
    name: values.name,
    location: values.location,
    installmentDay: values.installmentDay,
  };

  groupState.createSubmitting = true;
  setCreateGroupSubmitting(true);

  try {
    const res = await fetch(`${BASE_URL}/group`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      let msg = `Create failed (HTTP ${res.status})`;
      try {
        const body = await res.json();
        msg = body.message || body.error || msg;
      } catch {}
      throw new Error(msg);
    }

    showToast('Group created successfully', 'success');
    resetCreateGroupForm();
    await fetchGroups(false);
  } catch (err) {
    showToast(err.message || 'Failed to create group.', 'error');
  } finally {
    groupState.createSubmitting = false;
    setCreateGroupSubmitting(false);
  }
}

function setGroupListState(state, msg = '') {
  $('#grpListLoading')?.classList.add('hidden');
  $('#grpListError')?.classList.add('hidden');
  $('#grpListEmpty')?.classList.add('hidden');
  $('#grpTableWrap')?.classList.add('hidden');

  if (state === 'loading') $('#grpListLoading')?.classList.remove('hidden');
  if (state === 'error') {
    $('#grpListError')?.classList.remove('hidden');
    if (msg) {
      const msgEl = $('#grpListErrorMsg');
      if (msgEl) msgEl.textContent = msg;
    }
  }
  if (state === 'empty') $('#grpListEmpty')?.classList.remove('hidden');
  if (state === 'table') $('#grpTableWrap')?.classList.remove('hidden');
}

function normalizeGroupRecord(item) {
  return {
    id: item?.id ?? item?.groupId ?? '',
    name: item?.name ?? '',
    location: item?.location ?? '',
    installmentDay: normalizeGroupDay(item?.installmentDay ?? ''),
  };
}

function resolveGroupsArray(payload) {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.content)) return payload.content;
  return [];
}

function getGroupEndpointCandidates() {
  if (groupState.listEndpointInUse) {
    return [
      groupState.listEndpointInUse,
      ...GROUP_LIST_ENDPOINTS.filter(ep => ep !== groupState.listEndpointInUse),
    ];
  }
  return [...GROUP_LIST_ENDPOINTS];
}

function groupRowTemplate(group) {
  return `
    <tr class="group-row ${groupState.selectedGroupId === group.id ? 'active' : ''}" data-group-id="${escHtml(String(group.id))}">
      <td><span class="group-id-chip">${escHtml(String(group.id))}</span></td>
      <td>${escHtml(group.name || '—')}</td>
      <td>${escHtml(group.location || '—')}</td>
      <td><span class="group-installment-pill">${escHtml(group.installmentDay || '—')}</span></td>
    </tr>
  `;
}

function renderGroupTableList() {
  const body = $('#grpTableBody');
  if (!body) return;
  body.innerHTML = groupState.groups.map(groupRowTemplate).join('');

  $$('.group-row', body).forEach(row => {
    row.addEventListener('click', () => {
      const id = row.dataset.groupId;
      const selected = groupState.groups.find(g => String(g.id) === String(id));
      if (!selected) return;
      groupState.selectedGroupId = selected.id;
      renderGroupTableList();
      renderGroupDetail(selected);
    });
  });
}

function renderGroupDetail(group) {
  const empty = $('#grpDetailEmpty');
  const form = $('#grpDetailFormWrap');

  if (!group) {
    empty?.classList.remove('hidden');
    form?.classList.add('hidden');
    return;
  }

  empty?.classList.add('hidden');
  form?.classList.remove('hidden');

  $('#grp_edit_id').value = group.id ?? '';
  $('#grp_edit_name').value = group.name ?? '';
  $('#grp_edit_location').value = group.location ?? '';
  $('#grp_edit_installmentDay').value = group.installmentDay ?? '';
  clearGroupFieldErrors('edit');
}

async function fetchGroups(showLoader = true) {
  if (groupState.listLoading) return;
  groupState.listLoading = true;
  if (showLoader) setGroupListState('loading');

  let lastError = 'Unable to load groups.';
  const endpoints = getGroupEndpointCandidates();

  try {
    for (const ep of endpoints) {
      try {
        const res = await fetch(`${BASE_URL}${ep}`);

        if (!res.ok) {
          if ((res.status === 404 || res.status === 405) && ep !== endpoints[endpoints.length - 1]) continue;
          let errText = `Failed to load groups (HTTP ${res.status})`;
          try {
            const b = await res.json();
            errText = b.message || b.error || errText;
          } catch {}
          throw new Error(errText);
        }

        const payload = await res.json();
        const rawGroups = resolveGroupsArray(payload);
        groupState.groups = rawGroups.map(normalizeGroupRecord);
        groupState.listEndpointInUse = ep;

        if (!groupState.groups.length) {
          groupState.selectedGroupId = null;
          renderGroupDetail(null);
          setGroupListState('empty');
          return;
        }

        let selected = groupState.groups.find(g => String(g.id) === String(groupState.selectedGroupId));
        if (!selected) {
          selected = groupState.groups[0];
          groupState.selectedGroupId = selected.id;
        }

        renderGroupTableList();
        renderGroupDetail(selected);
        setGroupListState('table');
        return;
      } catch (err) {
        lastError = err.message || lastError;
      }
    }

    throw new Error(lastError);
  } catch (err) {
    setGroupListState('error', err.message || 'Unable to load groups.');
    renderGroupDetail(null);
  } finally {
    groupState.listLoading = false;
  }
}

function setUpdateGroupSubmitting(on) {
  const btn = $('#grpUpdateBtn');
  const txt = $('#grpUpdateBtnText');
  const spinner = $('#grpUpdateSpinner');
  if (btn) btn.disabled = on;
  if (txt) txt.textContent = on ? 'Updating...' : 'Update';
  if (spinner) spinner.classList.toggle('hidden', !on);
}

async function updateGroup() {
  if (groupState.updateSubmitting) return;
  const id = $('#grp_edit_id')?.value;
  const values = readGroupFormValues('edit');
  if (!validateGroupValues(values, 'edit')) return;

  const numericId = Number(id);
  if (!id || Number.isNaN(numericId)) {
    showToast('Invalid group id. Please reselect a group from the list.', 'error');
    return;
  }

  const payload = {
    id: numericId,
    name: values.name,
    location: values.location,
    installmentDay: values.installmentDay,
  };

  groupState.updateSubmitting = true;
  setUpdateGroupSubmitting(true);

  try {
    const res = await fetch(`${BASE_URL}/group`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      let msg = `Update failed (HTTP ${res.status})`;
      try {
        const body = await res.json();
        msg = body.message || body.error || msg;
      } catch {}
      throw new Error(msg);
    }

    showToast('Group updated successfully', 'success');
    await fetchGroups(false);
  } catch (err) {
    showToast(err.message || 'Failed to update group.', 'error');
  } finally {
    groupState.updateSubmitting = false;
    setUpdateGroupSubmitting(false);
  }
}

function initGroupModule() {
  if (!$('#section-groups')) return;

  initGroupTabs();

  $('#grpVerifyBtn')?.addEventListener('click', () => {
    const values = readGroupFormValues('create');
    if (validateGroupValues(values, 'create')) {
      showToast('Group form looks good. You can create now.', 'info');
    }
  });

  $('#grpCreateBtn')?.addEventListener('click', createGroup);
  $('#grpRefreshBtn')?.addEventListener('click', () => fetchGroups(true));
  $('#grpUpdateBtn')?.addEventListener('click', updateGroup);

  ['grp_name', 'grp_location', 'grp_installmentDay'].forEach(id => {
    $(`#${id}`)?.addEventListener('input', () => {
      const values = readGroupFormValues('create');
      validateGroupValues(values, 'create');
    });
  });

  ['grp_edit_name', 'grp_edit_location', 'grp_edit_installmentDay'].forEach(id => {
    $(`#${id}`)?.addEventListener('input', () => {
      const values = readGroupFormValues('edit');
      validateGroupValues(values, 'edit');
    });
  });

  renderGroupDetail(null);
  setGroupTab('create');
}

/* ===== COLLECTIONS MODULE =================================== */
const collectionsState = {
  selectedGroupId: null,
  customers: [],
  dayGroups: [],
  loading: false,
  editingLast: null, // {loanId, installmentId, node}
  addModalContext: null, // {loanId, groupId}
};

async function fetchCollectionsGroups() {
  try {
    const res = await fetch(`${BASE_URL}/group`);
    if (!res.ok) throw new Error('Failed to load groups');
    const payload = await res.json();
    const groups = resolveGroupsArray(payload).map(normalizeGroupRecord);
    const sel = $('#collectionsGroupSelect');
    if (sel) {
      sel.innerHTML = '<option value="">— Select a Group —</option>' +
groups.map(g => `<option value="${g.id}" data-loc="${escHtml(g.location)}" data-day="${escHtml(g.installmentDay)}">${escHtml(g.name)}</option>`).join('');    }
  } catch (err) {
    console.error('Collections: failed to load groups', err);
    const sel = $('#collectionsGroupSelect');
    if (sel) sel.innerHTML = '<option value="">— Unable to load groups —</option>';
  }
}

function renderCollectionsList() {
  const wrap = $('#collectionsList');
  const empty = $('#collectionsEmpty');
  const loading = $('#collectionsLoading');
  const printBtn = $('#printGroupReportBtn'); // NEW

  if (!wrap) return;
  loading.classList.add('hidden');

  if (!collectionsState.customers || collectionsState.customers.length === 0) {
    wrap.innerHTML = '';
    empty.classList.remove('hidden');
    // NEW: Hide button on empty
    if (printBtn) { printBtn.classList.add('hidden'); printBtn.disabled = true; }
    return;
  }

  empty.classList.add('hidden');
  // NEW: Show button when data exists
  if (printBtn) { printBtn.classList.remove('hidden'); printBtn.disabled = false; }

  wrap.innerHTML = `
    <div class="groups-table-wrap">
      <table class="groups-table">
        <thead>
          <tr>
            <th>Customer ID</th>
            <th>Name</th>
            <th>Guardian Name</th>
            <th>Mobile No</th>
            <th>Address</th>
          </tr>
        </thead>
        <tbody id="collectionsTableBody">
          ${collectionsState.customers.map((item, idx) => {
            const cust = item.loanRepaymentCustomerDetailsDto || {};
            const last = item.lastInstallment || null;
            const isRecent = last && isRecentCollection(last.dateTime);
            const rowClass = isRecent ? 'customer-row coll-row-trigger recently-collected' : 'customer-row coll-row-trigger';
            return `
              <tr class="${rowClass}" data-idx="${idx}" style="cursor:pointer;">
                <td><span class="group-id-chip">${escHtml(cust.customerId || '—')}</span></td>
                <td>${escHtml(cust.name || '—')}</td>
                <td>${escHtml(cust.gurdianName || '—')}</td>
                <td>${escHtml(cust.mobileNo || '—')}</td>
                <td>${escHtml(cust.address || '—')}</td>
              </tr>
              <tr class="coll-expand-row hidden" data-idx="${idx}">
                <td colspan="5">
                  ${renderCollectionsExpandedContent(item)}
                </td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    </div>
  `;

  // Attach handlers
  $$('.coll-row-trigger', wrap).forEach(row => {
    row.addEventListener('click', () => {
      const idx = row.dataset.idx;
      const expandRow = $(`tr.coll-expand-row[data-idx="${idx}"]`, wrap);
      if (expandRow) {
        const isHidden = expandRow.classList.contains('hidden');
        expandRow.classList.toggle('hidden');
        
        if (isHidden) {
          // Show and initialize handlers
          const updateBtn = expandRow.querySelector('.last-installment-update');
          const addBtn = expandRow.querySelector('.add-installment-btn');
          
          if (updateBtn) {
            updateBtn.addEventListener('click', (ev) => {
              ev.stopPropagation();
              const amtNode = expandRow.querySelector('.last-installment-amount');
              if (!amtNode) return;
              enterEditLastInstallment(amtNode, updateBtn);
            });
          }

          if (addBtn) {
            addBtn.addEventListener('click', (ev) => {
              ev.stopPropagation();
              const loanId = addBtn.dataset.loanId;
              const pre = addBtn.dataset.prefill;
              openAddInstallmentModal({ loanId, groupId: collectionsState.selectedGroupId, prefill: pre });
            });
          }
        }
      }
    });
  });
}

function renderCollectionsExpandedContent(item) {
  const cust = item.loanRepaymentCustomerDetailsDto || {};
  const loan = item.loan;
  const last = item.lastInstallment;

  return `
    <!-- Section A: Customer Details -->
    <div class="details-grid-section">
      <div class="details-section-title">Customer Details</div>
      <div class="details-grid">
        <div class="detail-item">
          <span class="detail-item-label">Name</span>
          <span class="detail-item-val">${escHtml(cust.name || '—')}</span>
        </div>
        <div class="detail-item">
          <span class="detail-item-label">Guardian Name</span>
          <span class="detail-item-val">${escHtml(cust.gurdianName || '—')}</span>
        </div>
        <div class="detail-item">
          <span class="detail-item-label">Mobile No</span>
          <span class="detail-item-val">${escHtml(cust.mobileNo || '—')}</span>
        </div>
        <div class="detail-item">
          <span class="detail-item-label">Address</span>
          <span class="detail-item-val">${escHtml(cust.address || '—')}</span>
        </div>
        <div class="detail-item">
          <span class="detail-item-label">Customer ID</span>
          <span class="detail-item-val">${escHtml(cust.customerId || '—')}</span>
        </div>
      </div>
    </div>

    <!-- Section B: Loan Details -->
    <div class="details-grid-section">
      <div class="details-section-title">Loan Details</div>
      ${loan ? `

      
          
        <div class="loan-meta-bar">
        <div class="loan-meta-item">
            <div class="loan-meta-label">Principal Amount</div>
            <div class="loan-meta-val">${fmt(loan.amount || 0)}</div>
          </div>
          <div class="loan-meta-item">
            <div class="loan-meta-label">Total Payable</div>
            <div class="loan-meta-val">${fmt(loan.totalPayable || 0)}</div>
          </div>
          <div class="loan-meta-item">
            <div class="loan-meta-label">Amount Paid</div>
            <div class="loan-meta-val">${fmt(loan.amountPaid || 0)}</div>
          </div>
          <div class="loan-meta-item">
            <div class="loan-meta-label">Remaining Amount</div>
            <div class="loan-meta-val">${fmt((loan.totalPayable || 0) - (loan.amountPaid || 0))}</div>
          </div>
          <div class="loan-meta-item">
            <div class="loan-meta-label">Installment Amount</div>
            <div class="loan-meta-val">${fmt(loan.installmentAmount || 0)}</div>
          </div>
          
        </div>
      ` : `
        <p class="empty-sub" style="padding:12px;text-align:center;">No active loan</p>
      `}
    </div>

    <!-- Section C: Installment Details -->
    <div class="details-grid-section">
      <div class="details-section-title">Installment Details</div>
      ${loan ? (last ? `
          
        <div style="display: flex; gap: 12px; align-items: flex-start;">
          <div class="detail-item" style="flex: 1;">
            <span class="detail-item-label">Last Installment Amount</span>
            <div class="loan-id-group">
              <span class="last-installment-amount" data-loan-id="${escHtml(String(last.loanId))}" data-installment-id="${escHtml(String(last.installmentId))}">${fmt(last.amount)}</span>
              <button class="btn btn-ghost last-installment-update">Update</button>
            </div>
          </div>
          
          <div class="detail-item" style="flex: 1;">
            <span class="detail-item-label">Collection Date & Time</span>
            <span class="detail-item-val">${fmtDateTime(last.dateTime)}</span>
          </div>
        </div>
      ` : `
        <div class="detail-item">
          <p class="empty-sub" style="padding:12px;">No installment records yet</p>
        </div>
      `) : `
        <p class="empty-sub" style="padding:12px;text-align:center;">No loan available</p>
      `}
      ${loan ? `<button class="btn btn-primary add-installment-btn" data-loan-id="${escHtml(String(loan.id || ''))}" data-prefill="${escHtml(String(loan.installmentAmount || ''))}">Add Installment</button>` : ''}
    </div>
  `;
}

function enterEditLastInstallment(amountNode, btn) {
  if (!amountNode || !btn) return;
  // If already editing this node, ignore
  if (collectionsState.editingLast && collectionsState.editingLast.node === amountNode) return;

  const currentText = amountNode.textContent || '';
  const numeric = parseFloat(currentText.replace(/[^0-9.-]+/g, '')) || 0;
  
  // Create input with form-input class for consistent styling
  const input = document.createElement('input');
  input.type = 'number';
  input.className = 'form-input';
  input.style.width = '100%';
  input.style.minHeight = '36px';
  input.value = numeric;

  const saveFn = async () => {
    const newAmt = parseFloat(input.value);
    if (isNaN(newAmt)) { showToast('Enter a valid amount', 'error'); return; }
    btn.disabled = true;
    btn.textContent = 'Saving...';

    const loanId = amountNode.dataset.loanId;
    const installmentId = amountNode.dataset.installmentId;
    const payload = {
      loanId: Number(loanId),
      installmentId: Number(installmentId),
      amount: newAmt,
      dateTime: new Date().toISOString(),
    };

    try {
      const res = await fetch(`${BASE_URL}/installment/update`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!res.ok) throw new Error('Update failed');
      showToast('Installment updated', 'success');
      // replace input with formatted text
      amountNode.textContent = fmt(newAmt);
      
      // --- NEW: Automatic Data Refresh ---
      // After successful update, re-fetch the group data to show updated UI
      const activeTab = $('.coll-tab.active')?.dataset.collTab;
      
      if (activeTab === 'byDay') {
        const daySel = $('#collectionsDaySelect');
        if (daySel && daySel.value) {
          setTimeout(() => daySel.dispatchEvent(new Event('change')), 500);
        }
      } else {
        const groupSel = $('#collectionsGroupSelect');
        if (groupSel && groupSel.value) {
          setTimeout(() => groupSel.dispatchEvent(new Event('change')), 500);
        }
      }
    } catch (err) {
      console.error('Update installment error', err);
      showToast('Unable to update installment', 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Update';
      // cleanup
      collectionsState.editingLast = null;
    }
  };

  // replace node content with input
  amountNode.textContent = '';
  amountNode.appendChild(input);
  input.focus();
  input.select();

  // change button to Save
  btn.textContent = 'Save';
  const onSaveClick = async (e) => { e.stopPropagation(); await saveFn(); btn.removeEventListener('click', onSaveClick); };
  btn.addEventListener('click', onSaveClick);

  // Allow Enter key to save
  const onKeydown = (e) => {
    if (e.key === 'Enter') {
      e.stopPropagation();
      saveFn();
      input.removeEventListener('keydown', onKeydown);
    } else if (e.key === 'Escape') {
      e.stopPropagation();
      // Cancel edit
      amountNode.textContent = currentText;
      btn.textContent = 'Update';
      btn.removeEventListener('click', onSaveClick);
      input.removeEventListener('keydown', onKeydown);
      collectionsState.editingLast = null;
    }
  };
  input.addEventListener('keydown', onKeydown);

  collectionsState.editingLast = { node: amountNode, btn, cleanup: () => { btn.textContent = 'Update'; } };
}

function openAddInstallmentModal(ctx) {
  collectionsState.addModalContext = ctx;
  const modal = $('#addInstallmentModal');
  const input = $('#addInstallmentAmount');
  if (!modal || !input) return;
  input.value = ctx.prefill || '';
  modal.classList.remove('hidden');
}

function closeAddInstallmentModal() {
  const modal = $('#addInstallmentModal');
  if (!modal) return;
  modal.classList.add('hidden');
  collectionsState.addModalContext = null;
}

// async function saveAddInstallment() {
//   const ctx = collectionsState.addModalContext;
//   if (!ctx) return;
//   const amtEl = $('#addInstallmentAmount');
//   const saveBtn = $('#addInstallmentSaveBtn');
//   if (!amtEl || !saveBtn) return;
//   const amt = parseFloat(amtEl.value);
//   if (isNaN(amt) || amt <= 0) { showToast('Enter a valid amount', 'error'); return; }

//   saveBtn.disabled = true;
//   saveBtn.textContent = 'Saving...';

//   const payload = {
//     loanId: Number(ctx.loanId),
//     amount: amt,
//     dateTime: new Date().toISOString(),
//   };

//   try {
//     const res = await fetch(`${BASE_URL}/installment/add`, {
//       method: 'POST',
//       headers: { 'Content-Type': 'application/json' },
//       body: JSON.stringify(payload),
//     });

//     if (!res.ok) throw new Error('Add installment failed');
//     showToast('Installment added', 'success');
//     closeAddInstallmentModal();
//     // refresh current group list
//     const sel = $('#collectionsGroupSelect');
//     if (sel && sel.value) {
//       // reuse handler
//       const ev = new Event('change'); sel.dispatchEvent(ev);
//     }
//   } catch (err) {
//     console.error('Add installment error', err);
//     showToast('Unable to add installment', 'error');
//   } finally {
//     saveBtn.disabled = false;
//     saveBtn.textContent = 'Save';
//   }
// }
async function saveAddInstallment() {
  const ctx = collectionsState.addModalContext;
  if (!ctx) return;
  const amtEl = $('#addInstallmentAmount');
  const saveBtn = $('#addInstallmentSaveBtn');
  if (!amtEl || !saveBtn) return;
  const amt = parseFloat(amtEl.value);
  if (isNaN(amt) || amt <= 0) { showToast('Enter a valid amount', 'error'); return; }

  saveBtn.disabled = true;
  saveBtn.textContent = 'Saving...';

  const payload = {
    loanId: Number(ctx.loanId),
    amount: amt,
    dateTime: new Date().toISOString(),
  };

  try {
    const res = await fetch(`${BASE_URL}/installment/add`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!res.ok) throw new Error('Add installment failed');
    showToast('Installment added', 'success');
    closeAddInstallmentModal();
    
    // --- NEW: Context-Aware Refresh ---
    // Check which tab is currently active to refresh the right list
    const activeTab = $('.coll-tab.active')?.dataset.collTab;
    
    if (activeTab === 'byDay') {
      const daySel = $('#collectionsDaySelect');
      if (daySel && daySel.value) daySel.dispatchEvent(new Event('change'));
    } else {
      const groupSel = $('#collectionsGroupSelect');
      if (groupSel && groupSel.value) groupSel.dispatchEvent(new Event('change'));
    }

  } catch (err) {
    console.error('Add installment error', err);
    showToast('Unable to add installment', 'error');
  } finally {
    saveBtn.disabled = false;
    saveBtn.textContent = 'Save';
  }
}

function initCollectionsModule() {
  if (!$('#section-collections')) return;

  // tabs
  $$('.coll-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      $$('.coll-tab').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const view = btn.dataset.collTab === 'byGroup' ? '#collByGroup' : '#collByDay';
      $$('.coll-view').forEach(v => v.classList.remove('active'));
      $(view)?.classList.add('active');
    });
  });

  fetchCollectionsGroups();

 $('#collectionsGroupSelect')?.addEventListener('change', async (e) => {
    const val = e.target.value;
    collectionsState.selectedGroupId = val || null;
    const wrap = $('#collectionsList');
    const empty = $('#collectionsEmpty');
    const loading = $('#collectionsLoading');
    const printBtn = $('#printGroupReportBtn'); // NEW

    // NEW: Hide button while loading new group
    if (printBtn) { printBtn.classList.add('hidden'); printBtn.disabled = true; }

    if (!val) {
      collectionsState.customers = [];
      renderCollectionsList();
      return;
    }
    loading.classList.remove('hidden');
    empty.classList.add('hidden');
    wrap.innerHTML = '';

    try {
      const res = await fetch(`${BASE_URL}/loan/group/${encodeURIComponent(val)}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      collectionsState.customers = Array.isArray(data) ? data : (data.data || []);
      renderCollectionsList();
    } catch (err) {
      console.error('Failed to fetch group loans:', err);
      showToast('Unable to load customers for group.', 'error');
      collectionsState.customers = [];
      renderCollectionsList();
    }
  });

  // modal buttons
  $('#addInstallmentCancel')?.addEventListener('click', closeAddInstallmentModal);
  $('#addInstallmentSaveBtn')?.addEventListener('click', saveAddInstallment);

  // BY DAY: Initialize day selector
  // Add inside initCollectionsModule()

// Requirement 1: Trigger API on Dropdown Change
// BY DAY: Initialize day selector
 // BY DAY: Initialize day selector
  $('#collectionsDaySelect')?.addEventListener('change', async (e) => {
    const selectedDay = e.target.value;
    const wrap = $('#collectionsDayList');
    const empty = $('#collectionsDayEmpty');
    const loading = $('#collectionsDayLoading');
    const printBtn = $('#printDayReportBtn'); // NEW

    // Hide/Disable print button while loading or empty
    if (printBtn) { printBtn.classList.add('hidden'); printBtn.disabled = true; }

    if (!selectedDay) {
      collectionsState.dayGroups = [];
      wrap.innerHTML = '';
      empty.classList.remove('hidden');
      loading.classList.add('hidden');
      return;
    }

    loading.classList.remove('hidden');
    empty.classList.add('hidden');
    wrap.innerHTML = '';

    try {
      const res = await fetch(`${BASE_URL}/loan/day?day=${encodeURIComponent(selectedDay)}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      collectionsState.dayGroups = Array.isArray(data) ? data : (data.data || []);
      
      renderCollectionsDayList();

      // Show/Enable print button on success
      if (collectionsState.dayGroups.length > 0 && printBtn) {
        printBtn.classList.remove('hidden');
        printBtn.disabled = false;
      }
    } catch (err) {
      console.error('Failed to fetch day loans:', err);
      showToast('Unable to load groups for this day.', 'error');
      collectionsState.dayGroups = [];
      wrap.innerHTML = '';
    } finally {
      loading.classList.add('hidden');
    }
  });

  // Attach PDF Print Action for the "By Day" tab
  $('#printDayReportBtn')?.addEventListener('click', generateDayCollectionPDF);

  // Attach PDF Print Action
  $('#printGroupReportBtn')?.addEventListener('click', generateCollectionPDF);
} // <--- This is the end of initCollectionsModule

async function generateDayCollectionPDF() {
  if (!collectionsState.dayGroups || collectionsState.dayGroups.length === 0) return;

  const daySelect = $('#collectionsDaySelect');
  const selectedDay = daySelect ? daySelect.options[daySelect.selectedIndex].text : 'Unknown Day';
  
  const btn = $('#printDayReportBtn');
  const text = $('#printDayReportText');
  const spinner = $('#printDayReportSpinner');

  // UI Loading State
  btn.disabled = true;
  text.textContent = "Generating...";
  spinner.classList.remove('hidden');

  try {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();

    // --- Document Header ---
    const generatedOn = new Date().toLocaleString('en-IN', { 
      day: '2-digit', month: 'short', year: 'numeric', 
      hour: '2-digit', minute: '2-digit', hour12: true 
    });

    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    doc.setTextColor(0, 41, 112);
    doc.text(`Daily Collections Report - ${selectedDay}`, 14, 20);
    
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(86, 106, 142);
    doc.text(`Report Generated On: ${generatedOn}`, 14, 26);

    let currentY = 35; // Starting Y position

    // --- Grand Totals Tracking ---
    let grandTotalLoan = 0;
    let grandTotalRem = 0;
    let grandTotalInst = 0;

    // --- Iterative Group Rendering ---
    // Keep track of actual printed group numbers in case some are skipped
    let printedGroupCount = 0; 

    collectionsState.dayGroups.forEach((groupData) => {
      const group = groupData.groupDto || {};
      const allCustomers = groupData.customerWithLoanDetailsList || [];

      // --- THE FIX: Filter out customers who do not have a loan ---
      const customers = allCustomers.filter(item => item.loan != null);

      // If the group has no customers with loans, skip printing this group entirely
      if (customers.length === 0) return;

      printedGroupCount++;

      // Avoid orphaning group sub-headers at the bottom of a page
      if (currentY > 250) {
        doc.addPage();
        currentY = 20;
      }

      // Group Sub-Header
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.setTextColor(13, 27, 62); // --text-primary
      doc.text(`${printedGroupCount}. Group: ${group.name || 'Unknown'}`, 14, currentY);
      
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.setTextColor(86, 106, 142); // --text-secondary
      doc.text(`Location: ${group.location || 'N/A'}`, 14, currentY + 5);
      
      currentY += 10;

      // Group Level Tracking
      const tableRows = [];
      let groupTotalLoan = 0;
      let groupTotalRem = 0;
      let groupTotalInst = 0;

      // Map Customer Data (Now guaranteed to only be customers with loans)
      customers.forEach(item => {
        const c = item.loanRepaymentCustomerDetailsDto || {};
        const l = item.loan; 
        const last = item.lastInstallment || null;

        const loanAmt = l.amount || 0;
        const paidAmt = l.amountPaid || 0;
        const remAmt = (l.totalPayable || 0) - paidAmt;
        const instAmt = l.installmentAmount || 0;
        const lastInstAmt = last ? last.amount : null;

        groupTotalLoan += loanAmt;
        groupTotalRem += remAmt;
        groupTotalInst += instAmt;

        tableRows.push([
          c.customerId || "-",
          c.name || "-",
          c.mobileNo || "-",
          loanAmt.toFixed(2),
          paidAmt.toFixed(2),
          remAmt.toFixed(2),
          instAmt.toFixed(2),
          lastInstAmt !== null ? lastInstAmt.toFixed(2) : "-"
        ]);
      });

      // Update Grand Totals
      grandTotalLoan += groupTotalLoan;
      grandTotalRem += groupTotalRem;
      grandTotalInst += groupTotalInst;

      // Render Customer Data Table
      doc.autoTable({
        startY: currentY,
        head: [["ID", "Name", "Mobile No", "Loan Amt", "Paid Amt", "Rem Amt", "Inst Amt", "Last Inst"]],
        body: tableRows,
        theme: 'striped',
        headStyles: { fillColor: [0, 186, 242], textColor: 255, fontStyle: 'bold' },
        styles: { fontSize: 8, cellPadding: 3 },
        alternateRowStyles: { fillColor: [242, 244, 248] },
        margin: { left: 14, right: 14 }
      });

      currentY = doc.lastAutoTable.finalY + 5;

      // Render Group Totals (Small Box)
      doc.autoTable({
        startY: currentY,
        head: [["Total Loan Amount", "Total Remaining", "Total Installment"]],
        body: [[
          `Rs. ${groupTotalLoan.toFixed(2)}`, 
          `Rs. ${groupTotalRem.toFixed(2)}`, 
          `Rs. ${groupTotalInst.toFixed(2)}`
        ]],
        theme: 'grid',
        headStyles: { fillColor: [228, 232, 240], textColor: [13, 27, 62] }, // Light gray header
        styles: { fontSize: 8, fontStyle: 'bold', halign: 'center', cellPadding: 3 },
        tableWidth: 150,
        margin: { left: 14 }
      });

      currentY = doc.lastAutoTable.finalY + 15; // Padding for the next group
    });

    // --- Combined Grand Totals ---
    if (currentY > 230) {
      doc.addPage();
      currentY = 20;
    }

    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.setTextColor(0, 41, 112);
    doc.text(`Combined Grand Totals for ${selectedDay}`, 14, currentY);

    doc.autoTable({
      startY: currentY + 5,
      head: [["Grand Total Loan", "Grand Total Remaining", "Grand Total Installment"]],
      body: [[
        `Rs. ${grandTotalLoan.toFixed(2)}`, 
        `Rs. ${grandTotalRem.toFixed(2)}`, 
        `Rs. ${grandTotalInst.toFixed(2)}`
      ]],
      theme: 'grid',
      headStyles: { fillColor: [0, 41, 112], textColor: 255 }, // Dark navy header
      styles: { fontSize: 10, fontStyle: 'bold', halign: 'center', cellPadding: 5 },
      margin: { left: 14, right: 14 }
    });

    // --- File Save ---
    const now = new Date();
    const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    doc.save(`Daily_Report_${selectedDay}_${dateStr}.pdf`);

  } catch (error) {
    console.error("Day PDF Generation Error: ", error);
    showToast('Failed to generate daily report PDF.', 'error');
  } finally {
    btn.disabled = false;
    text.textContent = "Export to PDF";
    spinner.classList.add('hidden');
  }
}
async function generateCollectionPDF() {
  if (!collectionsState.selectedGroupId || !collectionsState.customers || collectionsState.customers.length === 0) return;
  
  const btn = $('#printGroupReportBtn');
  const text = $('#printGroupReportText');
  const spinner = $('#printGroupReportSpinner');

  // UI Loading State
  btn.disabled = true;
  text.textContent = "Generating...";
  spinner.classList.remove('hidden');

  try {
    // 1. Get Group Details from Dropdown dataset
    const sel = $('#collectionsGroupSelect');
    const opt = sel.options[sel.selectedIndex];
    const groupDetails = {
      name: opt.text || 'Unknown Group',
      location: opt.dataset.loc || 'N/A',
      installmentDay: opt.dataset.day || 'N/A'
    };

    // 2. Initialize PDF
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    
    // 3. Header Layout
    const generatedOn = new Date().toLocaleString('en-IN', { 
      day: '2-digit', month: 'short', year: 'numeric', 
      hour: '2-digit', minute: '2-digit', hour12: true 
    });

    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.setTextColor(0, 41, 112);
    doc.text(`Collection Report: ${groupDetails.name}`, 14, 20);
    
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(86, 106, 142);
    doc.text(`Location: ${groupDetails.location}   |   Installment Day: ${groupDetails.installmentDay}`, 14, 27);
    doc.text(`Report Generated On: ${generatedOn}`, 14, 32);

    // 4. Main Data Table Layout & Mapping
    const tableColumns = ["ID", "Name", "Mobile No", "Loan Amt", "Paid Amt", "Rem Amt", "Inst. Amt", "Last Inst."];
    const tableRows = [];

    let totalLoan = 0;
    let totalRem = 0;
    let totalInst = 0;

    collectionsState.customers.forEach(item => {
      const c = item.loanRepaymentCustomerDetailsDto || {};
      const l = item.loan || {};
      const last = item.lastInstallment || {};

      const loanAmt = l.amount || 0;
      const paidAmt = l.amountPaid || 0;
      const remAmt = (l.totalPayable || 0) - paidAmt; 
      const instAmt = l.installmentAmount || 0;
      const lastInstAmt = last.amount || null;

      totalLoan += loanAmt;
      totalRem += remAmt;
      totalInst += instAmt;

      tableRows.push([
        c.customerId || "-",
        c.name || "-",
        c.mobileNo || "-",
        loanAmt.toFixed(2),
        paidAmt.toFixed(2),
        remAmt.toFixed(2),
        instAmt.toFixed(2),
        lastInstAmt !== null ? lastInstAmt.toFixed(2) : "-"
      ]);
    });

    doc.autoTable({
      startY: 38,
      head: [tableColumns],
      body: tableRows,
      theme: 'striped',
      headStyles: { fillColor: [0, 186, 242], textColor: 255, fontStyle: 'bold' },
      styles: { fontSize: 8, cellPadding: 3 },
      alternateRowStyles: { fillColor: [242, 244, 248] }
    });

    // 5. Summary/Totals Footer Table
    const finalY = doc.lastAutoTable.finalY || 40;

    doc.autoTable({
      startY: finalY + 10,
      head: [["Total Loan Amount", "Total Remaining Amount", "Total Installment Amount"]],
      body: [[`Rs. ${totalLoan.toFixed(2)}`, `Rs. ${totalRem.toFixed(2)}`, `Rs. ${totalInst.toFixed(2)}`]],
      theme: 'grid',
      headStyles: { fillColor: [0, 41, 112], textColor: 255 },
      styles: { fontSize: 9, fontStyle: 'bold', halign: 'center', cellPadding: 4 }
    });

    // 6. Save PDF
    // 6. Save PDF
    // Clean the group name to avoid invalid filename characters
    const safeGroupName = groupDetails.name.replace(/[^a-zA-Z0-9]/g, '_');
    
    // Get current date and time
    const now = new Date();
    
    // Format Date as YYYY-MM-DD
    const dateStr = now.getFullYear() + '-' + 
                    String(now.getMonth() + 1).padStart(2, '0') + '-' + 
                    String(now.getDate()).padStart(2, '0');
                    
    // Format Time as HH-MM-SS (Local time)
    const timeStr = String(now.getHours()).padStart(2, '0') + '-' + 
                    String(now.getMinutes()).padStart(2, '0') + '-' + 
                    String(now.getSeconds()).padStart(2, '0');

    // Trigger download with the new naming convention: GroupName_Date_Time.pdf
    doc.save(`${safeGroupName}_${dateStr}_${timeStr}.pdf`);

  } catch (error) {
    console.error("PDF Generation Error: ", error);
    showToast('Failed to generate PDF.', 'error');
  } finally {
    // Restore Button State
    btn.disabled = false;
    text.textContent = "Export to PDF";
    spinner.classList.add('hidden');
  }
}
function renderCollectionsDayList() {
  const wrap = $('#collectionsDayList');
  if (!wrap) return;

  if (!collectionsState.dayGroups || collectionsState.dayGroups.length === 0) {
    wrap.innerHTML = '<div class="empty-state" style="margin-top:18px;"><p>No groups found for this day.</p></div>';
    return;
  }

  // Generate HTML for Level 1 (Groups) -> Level 2 (Customers) -> Level 3 (Details)
  const htmlContent = collectionsState.dayGroups.map((groupData, groupIdx) => {
    const group = groupData.groupDto || {};
    
    // --- THE FIX: Filter out customers who do NOT have a loan ---
    const customers = (groupData.customerWithLoanDetailsList || []).filter(item => item.loan != null);

    // If a group has no customers with loans, skip rendering this group entirely
    if (customers.length === 0) {
      return '';
    }

    const groupId = `day-group-${groupIdx}`;
    
    return `
      <div class="collections-group-row" data-group-idx="${groupIdx}">
        
        <div class="coll-group-header" data-toggle="${groupId}">
          <svg class="toggle-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"/></svg>
          <div class="group-info">
            <div class="group-name">${escHtml(group.name || '—')}</div>
            <div class="group-meta">${escHtml(group.location || '—')} • ${escHtml(group.installmentDay || '—')}</div>
          </div>
          <div class="group-count">${customers.length} customer${customers.length !== 1 ? 's' : ''}</div>
        </div>

        <div class="coll-group-content hidden" id="${groupId}">
          ${customers.map((item, custIdx) => {
            const cust = item.loanRepaymentCustomerDetailsDto || {};
            const last = item.lastInstallment || null;
            const isRecent = last && isRecentCollection(last.dateTime);
            const headerClass = isRecent ? 'coll-cust-header recently-collected' : 'coll-cust-header';
            const itemId = `day-cust-${groupIdx}-${custIdx}`;
            
            return `
              <div class="collections-cust-row" data-cust-idx="${custIdx}">
                
                <div class="${headerClass}" data-toggle="${itemId}">
                  <svg class="toggle-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"/></svg>
                  <div class="customer-info">
                    <div class="cust-name">${escHtml(cust.customerId || '—')} — ${escHtml(cust.name || '—')}</div>
                    <div class="cust-meta">${escHtml(cust.mobileNo || '—')} • ${escHtml(cust.address || '—')}</div>
                  </div>
                </div>

                <div class="coll-cust-details hidden" id="${itemId}">
                  ${renderCollectionsExpandedContent(item)}
                </div>
                
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }).join('');

  // Handle the edge case where EVERY customer across ALL groups was filtered out
  if (!htmlContent.trim()) {
    wrap.innerHTML = '<div class="empty-state" style="margin-top:18px;"><p>No customers with active loans found for this day.</p></div>';
    return;
  }

  // Inject the generated HTML
  wrap.innerHTML = htmlContent;

  // Attach Event Listeners for Group Expansion
  $$('.coll-group-header', wrap).forEach(header => {
    header.addEventListener('click', () => {
      const toggleId = header.dataset.toggle;
      const content = $(`#${toggleId}`, wrap);
      if (content) {
        content.classList.toggle('hidden');
        const icon = header.querySelector('.toggle-icon');
        if (icon) {
          icon.style.transform = content.classList.contains('hidden') ? 'rotate(0deg)' : 'rotate(180deg)';
        }
      }
    });
  });

  // Attach Event Listeners for Customer Expansion & Actions
  $$('.coll-cust-header', wrap).forEach(header => {
    header.addEventListener('click', () => {
      const toggleId = header.dataset.toggle;
      const details = $(`#${toggleId}`, wrap);
      
      if (details) {
        details.classList.toggle('hidden');
        const icon = header.querySelector('.toggle-icon');
        if (icon) {
          icon.style.transform = details.classList.contains('hidden') ? 'rotate(0deg)' : 'rotate(180deg)';
        }

        // Initialize dynamic buttons ONLY when expanded
        if (!details.classList.contains('hidden')) {
          const updateBtn = details.querySelector('.last-installment-update');
          const addBtn = details.querySelector('.add-installment-btn');
          
          if (updateBtn && !updateBtn.hasAttribute('data-handler-attached')) {
            updateBtn.setAttribute('data-handler-attached', 'true');
            updateBtn.addEventListener('click', (ev) => {
              ev.stopPropagation();
              const amtNode = details.querySelector('.last-installment-amount');
              if (amtNode) enterEditLastInstallment(amtNode, updateBtn);
            });
          }

          if (addBtn && !addBtn.hasAttribute('data-handler-attached')) {
            addBtn.setAttribute('data-handler-attached', 'true');
            addBtn.addEventListener('click', (ev) => {
              ev.stopPropagation();
              openAddInstallmentModal({ 
                loanId: addBtn.dataset.loanId, 
                groupId: null, 
                prefill: addBtn.dataset.prefill 
              });
            });
          }
        }
      }
    });
  });
}

/* ===== END COLLECTIONS MODULE =============================== */

/* ===== LOAN MODULE =========================================== */
const loanState = {
  customer: null,
  fetchingCustomer: false,
  submitting: false,
  _totalPayable: 0,
  _emi: 0,
};

function numberToWords(num) {
  if (!num || isNaN(num) || num <= 0) return '';
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven',
    'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen',
    'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty',
    'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  function twoDigit(n) {
    if (n < 20) return ones[n];
    return tens[Math.floor(n / 10)] + (n % 10 ? ' ' + ones[n % 10] : '');
  }
  function threeDigit(n) {
    if (n >= 100) return ones[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' ' + twoDigit(n % 100) : '');
    return twoDigit(n);
  }

  const n = Math.floor(num);
  if (n === 0) return 'Zero';

  const crore  = Math.floor(n / 10000000);
  const lakh   = Math.floor((n % 10000000) / 100000);
  const thou   = Math.floor((n % 100000)   / 1000);
  const rest   = n % 1000;

  let words = '';
  if (crore)  words += threeDigit(crore) + ' Crore ';
  if (lakh)   words += twoDigit(lakh)    + ' Lakh ';
  if (thou)   words += twoDigit(thou)    + ' Thousand ';
  if (rest)   words += threeDigit(rest);

  return words.trim() + ' Rupees Only';
}

function recalcLoan() {
  const amount       = parseFloat($('#ln_amount')?.value) || 0;
  const installments = parseInt($('#ln_installments')?.value) || 0;
  const rate         = 24; // fixed annual interest rate for calculation

  const tpField  = $('#ln_totalPayable');
  const emiField = $('#ln_emi');

  if (amount > 0 && installments > 0) {
    const durationYears = 1;
    const totalPayable  = amount + (amount * rate * durationYears / 100);
    const emi           = totalPayable / installments;

    loanState._totalPayable = totalPayable;
    loanState._emi          = emi;

    if (tpField)  tpField.value  = fmt(totalPayable);
    if (emiField) emiField.value = fmt(emi);

    updateLiveBreakdown(amount, rate, totalPayable, emi, installments);
  } else {
    loanState._totalPayable = 0;
    loanState._emi          = 0;
    if (tpField)  tpField.value  = '';
    if (emiField) emiField.value = '';
    clearLiveBreakdown();
  }

  const wordsEl = $('#lnAmountWords');
  if (wordsEl) {
    if (amount >= 1) {
      wordsEl.textContent = numberToWords(amount);
      wordsEl.classList.remove('hidden');
    } else {
      wordsEl.classList.add('hidden');
    }
  }
}

function updateLiveBreakdown(amount, rate, total, emi, installments) {
  $('#lcgEmpty')?.classList.add('hidden');
  $('#lcgBreakdown')?.classList.remove('hidden');

  const durationYears = installments / 12;
  const interest = total - amount;

  const p = (id, val) => { const el = $(`#${id}`); if (el) el.textContent = val; };
  p('lcg_principal', fmt(amount));
  p('lcg_interest',  fmt(interest));
  p('lcg_total',     fmt(total));
  p('lcg_emi',       fmt(emi));
}

function clearLiveBreakdown() {
  $('#lcgEmpty')?.classList.remove('hidden');
  $('#lcgBreakdown')?.classList.add('hidden');
}

async function fetchLoanCustomer() {
  if (loanState.fetchingCustomer) return;

  const custIdEl = $('#ln_custId');
  const rawId    = custIdEl?.value?.trim().toUpperCase();
  const errEl    = $('#ln_err_custId');

  loanState.customer = null;
  $('#lnCustPreview')?.classList.add('hidden');
  $('#lnCustNotFound')?.classList.add('hidden');
  if (errEl) errEl.textContent = '';

  if (!rawId) {
    if (errEl) errEl.textContent = 'Please enter a Customer ID.';
    custIdEl?.focus();
    return;
  }

  const btn     = $('#lnCustSearchBtn');
  const icon    = $('#lnSearchIcon');
  const spinner = $('#lnSearchSpinner');

  loanState.fetchingCustomer = true;
  if (btn) btn.disabled = true;
  icon?.classList.add('hidden');
  spinner?.classList.remove('hidden');

  try {
    const res = await fetch(`${BASE_URL}/customer/shortDetails/${encodeURIComponent(rawId)}`);

    if (res.status === 404) {
      const notFound = $('#lnCustNotFound');
      const msg      = $('#lnCustNotFoundMsg');
      if (msg) msg.textContent = `No customer found for ID "${rawId}".`;
      notFound?.classList.remove('hidden');
      return;
    }

    const data = await res.json();

    if (!res.ok) {
      const notFound = $('#lnCustNotFound');
      const msg      = $('#lnCustNotFoundMsg');
      if (msg) msg.textContent = data.message;
      notFound?.classList.remove('hidden');
      return;
    }

    loanState.customer = data;
    renderLoanCustomerPreview(data);

  } catch (err) {
    const notFound = $('#lnCustNotFound');
    const msg      = $('#lnCustNotFoundMsg');
    if (msg) msg.textContent = 'Unable to reach server. Check your connection.';
    notFound?.classList.remove('hidden');
    console.error('Customer fetch error:', err);
  } finally {
    loanState.fetchingCustomer = false;
    if (btn) btn.disabled = false;
    icon?.classList.remove('hidden');
    spinner?.classList.add('hidden');
  }
}

function renderLoanCustomerPreview(c) {
  const preview    = $('#lnCustPreview');
  const avatarEl   = $('#lnCustAvatar');
  const nameEl     = $('#lnCustName');
  const metaEl     = $('#lnCustMeta');
  const detailsEl  = $('#lnCustDetailsGrid');

  if (!preview) return;

  const ini = initials(c.name || '');
  if (avatarEl) avatarEl.textContent = ini || '?';
  if (nameEl)   nameEl.textContent   = c.name || '—';
  if (metaEl)   metaEl.textContent   = `${c.customerId || ''}  •  ${c.gender || ''}  •  ${c.mobileNo ? '+91 ' + c.mobileNo : '—'}`;

  if (detailsEl) {
    const items = [
      { label: 'Address',  val: c.address || '—' },
      { label: 'Guardian', val: c.gurdianName || '—' },
      { label: 'Aadhaar No',   val: c.aadharNo ? maskAadhar(c.aadharNo) : '—' },
      { label: 'Joined',   val: c.accountCreationDate ? fmtDate(c.accountCreationDate) : '—' },
      { label: 'Group',    val: c.group?.name || '—' },
      { label: 'Location', val: c.group?.location || '—' },
      { label: 'Installment Day', val: c.group?.installmentDay || '—' }
    ];
    detailsEl.innerHTML = items.map(item => `
      <div class="ln-cust-detail-item">
        <span class="ln-cust-detail-label">${item.label}</span>
        <span class="ln-cust-detail-val">${escHtml(item.val)}</span>
      </div>
    `).join('');
    
    // Add Group Details section below the main details grid
    // Add Group Details section below the main details grid
   // Add Group Details section below the main details grid
    // const grp = c.group || {};
    // const groupHtml = `
    //   <div style="margin-top:10px; width: 100%;">
    //     <div class="ln-section-label">Group Details</div>
    //     <div style="margin-top:8px; display: flex; width: 100%; gap: 8px;">
    //       <div class="ln-cust-detail-item" style="flex: 1; min-width: 0;">
    //         <span class="ln-cust-detail-label">Group Name</span>
    //         <span class="ln-cust-detail-val">${escHtml(grp.name || '—')}</span>
    //       </div>
    //       <div class="ln-cust-detail-item" style="flex: 1; min-width: 0;">
    //         <span class="ln-cust-detail-label">Location</span>
    //         <span class="ln-cust-detail-val">${escHtml(grp.location || '—')}</span>
    //       </div>
    //       <div class="ln-cust-detail-item" style="flex: 1; min-width: 0;">
    //         <span class="ln-cust-detail-label">Installment Day</span>
    //         <span class="ln-cust-detail-val">${escHtml(grp.installmentDay || '—')}</span>
    //       </div>
    //     </div>
    //   </div>
    // `;

    // detailsEl.insertAdjacentHTML('beforeend', groupHtml);
  }

  preview.classList.remove('hidden');
}

function validateLoanForm() {
  let valid = true;
  const setErr = (id, msg) => {
    const el = $(`#ln_err_${id}`);
    if (el) el.textContent = msg;
    if (msg) valid = false;
  };
  const clearAll = () => {
    ['custId', 'amount', 'installments', ] //'rate', 'dayOfCollect' removed for now
      .forEach(id => { const el = $(`#ln_err_${id}`); if (el) el.textContent = ''; });
  };

  clearAll();

  if (!loanState.customer) {
    setErr('custId', 'Fetch a valid customer before generating a loan.');
  }

  const amount = parseFloat($('#ln_amount')?.value);
  if (!$('#ln_amount')?.value || isNaN(amount) || amount < 1000) {
    setErr('amount', 'Minimum loan amount is ₹1,000.');
  }

  const inst = parseInt($('#ln_installments')?.value);
  if (!$('#ln_installments')?.value || isNaN(inst) || inst < 1) {
    setErr('installments', 'Minimum 1 installment required.');
  }

  // const rate = parseFloat($('#ln_rate_input')?.value);
  // if ($('#ln_rate_input')?.value === '' || isNaN(rate) || rate < 0) {
  //   setErr('rate', 'Enter a valid interest rate (0 or above).');
  // }

  // if (!$('#ln_dayOfCollect')?.value) {
  //   setErr('dayOfCollect', 'Please select a collection day.');
  // }

  return valid;
}

function openLoanReviewModal() {
  if (!validateLoanForm()) {
    const toast = $('#loanFormToast');
    if (toast) {
      toast.className = 'form-toast error';
      toast.textContent = 'Please fix the errors above before continuing.';
      setTimeout(() => toast.className = 'form-toast hidden', 4000);
    }
    return;
  }

  const c     = loanState.customer;
  const amount = parseFloat($('#ln_amount').value);
  const inst   = parseInt($('#ln_installments').value);
  // const rate   = parseFloat($('#ln_rate_input').value);
  // const day    = $('#ln_dayOfCollect').value;

  const strip = $('#lrmCustomerStrip');
  if (strip) {
    strip.innerHTML = `
      <div class="lrm-cust-av">${escHtml(initials(c.name || ''))}</div>
      <div class="lrm-cust-info">
        <div class="lrm-cust-name">${escHtml(c.name || '—')}</div>
        <div class="lrm-cust-sub">${escHtml(c.address || '—')}</div>
      </div>
      <div class="lrm-cust-id-chip">ID: ${escHtml(c.customerId || '—')}</div>
    `;
  }

  const kf = $('#lrmKeyFigures');
  if (kf) {
    kf.innerHTML = `
      <div class="lrm-key-item highlight-amount">
        <span class="lrm-key-label">Loan Amount</span>
        <span class="lrm-key-val">${fmt(amount)}</span>
      </div>
      
      <div class="lrm-key-item highlight-total">
        <span class="lrm-key-label">Total Payable</span>
        <span class="lrm-key-val">${fmt(loanState._totalPayable)}</span>
      </div>
      <div class="lrm-key-item highlight-emi">
        <span class="lrm-key-label">Installment Amount</span>
        <span class="lrm-key-val">${fmt(loanState._emi)}</span>
      </div>
    `;
  }

  const dg = $('#lrmDetailsGrid');
  if (dg) {
    const items = [
      { label: 'Customer ID',   val: c.customerId },
      { label: 'Customer Name', val: c.name },
      { label: 'Guardian',      val: c.gurdianName },
      { label: 'Mobile',        val: c.mobileNo ? '+91 ' + c.mobileNo : '—' },
      { label: 'No. of Installments',   val: inst },
      // { label: 'Collection Day',val: day },
      { label: 'Amount in Words', val: numberToWords(amount) },
    ];
    dg.innerHTML = items.map(item => `
      <div class="lrm-detail-item">
        <span class="lrm-detail-label">${item.label}</span>
        <span class="lrm-detail-val">${escHtml(String(item.val || '—'))}</span>
      </div>
    `).join('');
  }

  const mt = $('#lrmToast');
  if (mt) mt.className = 'lrm-toast hidden';

  $('#loanReviewModal')?.classList.remove('hidden');
}

async function confirmCreateLoan() {
  if (loanState.submitting) return;

  const c      = loanState.customer;
  const amount = parseFloat($('#ln_amount').value);
  const inst   = parseInt($('#ln_installments').value);
  const rate   = parseFloat(24.0);//fixed 24% annual interest for now
  const day    = 'NA';// will remove later

  const payload = {
    customerId:        c.customerId,
    amount:            parseFloat(amount.toFixed(2)),
    noOfInstallment:   inst,
    totalPayable:      parseFloat(loanState._totalPayable.toFixed(2)),
    interestRate:      parseFloat(rate.toFixed(2)),
    dayOfCollect:      day.charAt(0) + day.slice(1).toLowerCase(),
    installmentAmount: loanState._emi.toFixed(2),
  };

  const confirmBtn  = $('#lrmConfirmBtn');
  const confirmText = $('#lrmConfirmText');
  const spinner     = $('#lrmConfirmSpinner');
  const toast       = $('#lrmToast');

  loanState.submitting = true;
  if (confirmBtn) confirmBtn.disabled = true;
  if (confirmText) confirmText.textContent = 'Creating Loan...';
  spinner?.classList.remove('hidden');
  if (toast) toast.className = 'lrm-toast hidden';

  try {
    const res = await fetch(`${BASE_URL}/loan/add`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (res.ok || res.status === 201) {
      $('#loanReviewModal')?.classList.add('hidden');
      showLoanSuccess(payload, c);
      resetLoanForm();
    } else {
      let errMsg = '';
      try {
        const body = await res.json();
        errMsg = body.message || body.error || res.statusText;
      } catch {
        errMsg = res.statusText || 'Loan creation failed.';
      }
      if (toast) {
        toast.className = 'lrm-toast error';
        toast.textContent = errMsg;
      }
    }
  } catch (err) {
    if (toast) {
      toast.className = 'lrm-toast error';
      toast.textContent = 'Unable to reach server. Please check your connection.';
    }
    console.error('Loan create error:', err);
  } finally {
    loanState.submitting = false;
    if (confirmBtn) confirmBtn.disabled = false;
    if (confirmText) confirmText.innerHTML = 'Confirm &amp; Create Loan';
    spinner?.classList.add('hidden');
  }
}

function showLoanSuccess(payload, customer) {
  const modal    = $('#successModal');
  const title    = modal?.querySelector('.modal-title');
  const sub      = $('#modalSub');
  const idChip   = $('#modalCustId');
  const nameChip = $('#modalCustName');

  if (title)    title.textContent    = 'Loan Generated!';
  if (sub)      sub.textContent      = 'The loan has been successfully created in the system.';
  if (idChip)   idChip.textContent   = '🆔 ' + (customer.customerId || '—');
  if (nameChip) nameChip.textContent = '💰 ' + fmt(payload.amount);

  const detailRow = modal?.querySelector('.modal-detail-row');
  if (detailRow) {
    detailRow.innerHTML = `
      <div class="modal-chip">🆔 ${escHtml(customer.customerId || '—')}</div>
      <div class="modal-chip">👤 ${escHtml(customer.name || '—')}</div>
      <div class="modal-chip">💰 ${escHtml(fmt(payload.amount))}</div>
      <div class="modal-chip">📅 EMI ${escHtml(fmt(parseFloat(payload.installmentAmount)))}</div>
    `;
  }

  modal?.classList.remove('hidden');
}

function resetLoanForm() {
  ['ln_custId', 'ln_amount', 'ln_installments', 'ln_rate_input',
   'ln_dayOfCollect', 'ln_totalPayable', 'ln_emi'].forEach(id => {
    const el = $(`#${id}`);
    if (el) { el.value = ''; el.classList.remove('error'); }
  });
  ['ln_err_custId', 'ln_err_amount', 'ln_err_installments',
   'ln_err_rate', 'ln_err_dayOfCollect'].forEach(id => {
    const el = $(`#${id}`); if (el) el.textContent = '';
  });

  loanState.customer      = null;
  loanState._totalPayable = 0;
  loanState._emi          = 0;

  $('#lnCustPreview')?.classList.add('hidden');
  $('#lnCustNotFound')?.classList.add('hidden');
  $('#lnAmountWords')?.classList.add('hidden');
  $('#loanFormToast')?.classList.add('hidden');
  clearLiveBreakdown();
}

function initLoanModule() {
  $('#lnCustSearchBtn')?.addEventListener('click', fetchLoanCustomer);
  $('#ln_custId')?.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); fetchLoanCustomer(); }
  });

  ['ln_amount', 'ln_installments', 'ln_rate_input'].forEach(id => {
    $(`#${id}`)?.addEventListener('input', recalcLoan);
  });

  $('#lnGenerateBtn')?.addEventListener('click', openLoanReviewModal);
  $('#lnResetBtn')?.addEventListener('click', resetLoanForm);
  $('#lrmBackBtn')?.addEventListener('click', () => $('#loanReviewModal')?.classList.add('hidden'));
  $('#lrmCloseX')?.addEventListener('click', () => $('#loanReviewModal')?.classList.add('hidden'));
  $('#loanReviewModal')?.addEventListener('click', e => {
    if (e.target === $('#loanReviewModal')) $('#loanReviewModal')?.classList.add('hidden');
  });

  $('#lrmConfirmBtn')?.addEventListener('click', confirmCreateLoan);

  $('#ln_custId')?.addEventListener('input', function() {
    const pos = this.selectionStart;
    this.value = this.value.toUpperCase();
    try { this.setSelectionRange(pos, pos); } catch {}
  });
}

const BASE_URL = 'http://localhost:8080';

/* ===== INIT ================================================== */
document.addEventListener('DOMContentLoaded', () => {
  startClock();
  initSidebar();
  initNavigation();
  initViewToggle();
  initGroupSearch();
  initUppercaseInputs();
  initNumericInputs();
  initStepNavigation();
  initRegistrationGroupField();
  initSubmit();
  initSearch();
  initGroupModule();
  initCollectionsModule();
  initLoanModule();
  initDocumentViewer();
});
/* ===== DOCUMENT VIEWER MODULE ===== */

// Requirement 3: State Management
let currentDocBlobUrl = null; 

// Base64 to Blob Utility (Keep your existing one)
function base64ToBlob(base64Data, contentType) {
  contentType = contentType || '';
  const sliceSize = 512;
  const base64String = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
  const byteCharacters = atob(base64String);
  const byteArrays = [];

  for (let offset = 0; offset < byteCharacters.length; offset += sliceSize) {
    const slice = byteCharacters.slice(offset, offset + sliceSize);
    const byteNumbers = new Array(slice.length);
    for (let i = 0; i < slice.length; i++) { byteNumbers[i] = slice.charCodeAt(i); }
    byteArrays.push(new Uint8Array(byteNumbers));
  }
  return new Blob(byteArrays, { type: contentType });
}

// Fetch and Render Logic
async function viewCustomerDocument(customerId, btnElement) {
  if (!customerId) return;
  
  const originalText = btnElement.innerHTML;
  btnElement.disabled = true;
  btnElement.innerHTML = `<span class="btn-spinner"></span> Loading...`;

  try {
    const res = await fetch(`${BASE_URL}/download/customer/${encodeURIComponent(customerId)}`);
    if (!res.ok) throw new Error(res.status === 404 ? "Document not found." : `HTTP Error: ${res.status}`);

    const data = await res.json();
    if (!data.documentContent) throw new Error("No document content received.");

    const mimeType = data.fileType || 'application/pdf';
    const blob = base64ToBlob(data.documentContent, mimeType);
    
    // Requirement 3: Memory Cleanup - Destroy previous URL before creating a new one
    if (currentDocBlobUrl) {
      URL.revokeObjectURL(currentDocBlobUrl);
    }
    
    // Requirement 3: Generate and store Object URL
    currentDocBlobUrl = URL.createObjectURL(blob);
    
    // Set iframe source and open drawer
    $('#docPreviewFrame').src = currentDocBlobUrl;
    openDocDrawer();

  } catch (err) {
    console.error("Document Viewer Error:", err);
    showToast(err.message || 'Failed to load the document.', 'error');
  } finally {
    btnElement.disabled = false;
    btnElement.innerHTML = originalText;
  }
}

/* --- DRAWER CONTROLS --- */

function openDocDrawer() {
  const overlay = $('#docDrawerOverlay');
  const drawer = $('#docDrawer');
  
  overlay.classList.remove('hidden');
  drawer.classList.remove('hidden');
  
  // Slight delay to allow display:block to render before triggering the slide transform
  setTimeout(() => {
    drawer.classList.add('open');
  }, 10);
}

function closeDocDrawer() {
  const overlay = $('#docDrawerOverlay');
  const drawer = $('#docDrawer');
  const iframe = $('#docPreviewFrame');
  
  // Slide out
  drawer.classList.remove('open');
  
  // Wait for the slide transition to complete (300ms matches CSS)
  setTimeout(() => {
    overlay.classList.add('hidden');
    drawer.classList.add('hidden');
    
    // Clear iframe to stop playback/rendering
    iframe.src = '';
    
    // Requirement 3: Memory Cleanup on Close
    if (currentDocBlobUrl) {
      URL.revokeObjectURL(currentDocBlobUrl);
      currentDocBlobUrl = null;
    }
  }, 300);
}

// Ensure you call this function on DOMContentLoaded inside your init() function!
function initDocumentViewer() {
  // Bind close actions to the X button and the dark backdrop
  $('#docDrawerCloseBtn')?.addEventListener('click', closeDocDrawer);
  $('#docDrawerOverlay')?.addEventListener('click', closeDocDrawer);
}

