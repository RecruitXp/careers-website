'use strict';

(function () {

  // ── 1. Apply brand colours from config ─────────────────────────────────── //
  const R = document.documentElement.style;
  R.setProperty('--color-primary',        CONFIG.colors.primary);
  R.setProperty('--color-primary-dark',   CONFIG.colors.primaryDark);
  R.setProperty('--color-secondary',      CONFIG.colors.secondary);
  R.setProperty('--color-secondary-dark', CONFIG.colors.secondaryDark);

  // ── 2. Logo ────────────────────────────────────────────────────────────── //
  // Website and e-mail links and the footer are rendered into the HTML by server.js so crawlers
  // see them; only the logo is built here.
  const logoEl = document.getElementById('company-logo');
  if (CONFIG.company.logo) {
    const img = document.createElement('img');
    img.src = CONFIG.company.logo;
    img.alt = CONFIG.company.logoAlt || CONFIG.company.name;
    img.className = 'h-8 w-auto';
    logoEl.replaceChildren(img);
  } else {
    logoEl.replaceChildren(makeEl('span', 'text-xl font-bold accent-text', CONFIG.company.name));
  }

  function setText(id, text) {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  }

  // ── 3. Helpers ─────────────────────────────────────────────────────────── //
  // Job fields are recruiter-typed text: they are put on the page as text nodes, never as HTML.
  function makeEl(tag, className, text) {
    const el = document.createElement(tag);
    el.className = className;
    el.textContent = text;
    return el;
  }

  var mdToHtml = SafeHtml.mdToHtml;

  // The job arrives as the domain shape from job-service's published-jobs endpoint (PascalCase
  // keys, the stored values) — not as schema.org. The JobPosting JSON-LD is built server-side and
  // is already in this page's <head> by the time this script runs; see server.js.
  function fmtType(t) {
    return ({ 'full-time': 'Full-time', 'part-time': 'Part-time', contract: 'Contract', temporary: 'Temporary', internship: 'Internship' })[(t || '').toLowerCase()] || t || '';
  }
  function fmtMode(m) {
    return ({ remote: 'Remote', hybrid: 'Hybrid', onsite: 'On-site', 'on-site': 'On-site' })[(m || '').toLowerCase()] || m || '';
  }
  function fmtXp(e) {
    return ({ entry: 'Entry-level', mid: 'Mid-level', senior: 'Senior', executive: 'Executive' })[(e || '').toLowerCase()] || e || '';
  }
  function fmtSalary(job) {
    const cur = job.SalaryCurrency || '';
    const k = function(n) { return n >= 1000 ? Math.round(n / 1000) + 'k' : n; };
    if (job.SalaryMin != null && job.SalaryMax != null) return cur + ' ' + k(job.SalaryMin) + '–' + k(job.SalaryMax) + '/yr';
    if (job.SalaryMin != null) return cur + ' ' + k(job.SalaryMin) + '/yr';
    if (job.SalaryMax != null) return cur + ' ' + k(job.SalaryMax) + '/yr';
    return null;
  }
  function modeColorClass(mode) {
    return { Remote: 'bg-green-50 text-green-700', Hybrid: 'bg-blue-50 text-blue-700', 'On-site': 'bg-orange-50 text-orange-700' }[mode] || 'bg-white/20 text-white';
  }
  function loc(job) {
    return job.Location || '';
  }

  // ── 4. State ────────────────────────────────────────────────────────────── //
  var currentJob   = null;
  var parsedSkills = [];

  // ── 5. Render job detail ─────────────────────────────────────────────────── //
  function renderJob(job) {
    document.title = job.Title + ' — ' + CONFIG.company.name;

    var metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) {
      metaDesc.setAttribute('content', job.Title + ' at ' + CONFIG.company.name + (loc(job) ? ' · ' + loc(job) : ''));
    }

    setText('job-title',    job.Title);
    setText('job-location', loc(job));
    document.getElementById('job-location').classList.toggle('hidden', !loc(job));

    var mode   = fmtMode(job.WorkMode);
    var modeEl = document.getElementById('job-mode');
    if (mode) {
      modeEl.textContent = mode;
      modeEl.className   = 'text-sm px-3 py-1 rounded-full font-medium ' + modeColorClass(mode);
    } else {
      modeEl.classList.add('hidden');
    }

    var typeEl = document.getElementById('job-type');
    typeEl.textContent = fmtType(job.EmploymentType);
    typeEl.classList.toggle('hidden', !job.EmploymentType);

    var xpEl = document.getElementById('job-xp');
    xpEl.textContent = fmtXp(job.ExperienceLevel);
    xpEl.classList.toggle('hidden', !job.ExperienceLevel);

    var salary = fmtSalary(job);
    document.getElementById('job-salary').textContent = salary || '';
    document.getElementById('job-salary-wrap').classList.toggle('hidden', !salary);

    document.getElementById('job-description').innerHTML = mdToHtml(job.Description || '');

    var skillsWrap = document.getElementById('job-skills-wrap');
    if (job.Skills && job.Skills.length) {
      document.getElementById('job-skills').replaceChildren.apply(
        document.getElementById('job-skills'),
        job.Skills.map(function(s) { return makeEl('span', 'text-sm px-3 py-1 rounded-full tag-skill font-medium', s); })
      );
      skillsWrap.classList.remove('hidden');
    }

    var beneWrap = document.getElementById('job-benefits-wrap');
    if (job.Benefits && job.Benefits.length) {
      document.getElementById('job-benefits').replaceChildren.apply(
        document.getElementById('job-benefits'),
        job.Benefits.map(function(b) { return makeEl('span', 'text-sm px-3 py-1 rounded-full bg-green-50 text-green-700 font-medium', '✓ ' + b); })
      );
      beneWrap.classList.remove('hidden');
    }

    // Pre-fill hidden job ID and title for the apply modal
    document.getElementById('apply-job-id').value = job.Id;
    setText('apply-job-title', job.Title);

    document.getElementById('job-loading').classList.add('hidden');
    document.getElementById('job-content').classList.remove('hidden');
  }

  // ── 6. Take the job from the server-rendered payload ─────────────────────── //
  // No fetch and no slug parsing: server.js resolved the slug, already answered 404 if there was
  // no published job for it, and rendered both the payload and the JobPosting JSON-LD into this
  // page's <head>. window.__JOB__ === null is that 404 page.
  function show404() {
    document.getElementById('job-loading').classList.add('hidden');
    document.getElementById('job-error').classList.remove('hidden');
  }

  if (window.__JOB__) {
    currentJob = window.__JOB__;
    renderJob(currentJob);
  } else {
    show404();
  }

  // ── 7. Apply modal ───────────────────────────────────────────────────────── //
  // Inputs that can carry their own message, keyed as ApplyRules names them.
  var FIELD_INPUTS = {
    first: 'f-first', last: 'f-last', email: 'f-email', phone: 'f-phone',
    linkedin: 'f-linkedin', yoe: 'f-yoe', cv: 'f-cv', terms: 'f-terms',
  };
  var applicantMemory = ApplyRules.createApplicantMemory(sessionStorageOrNull());

  function sessionStorageOrNull() {
    try {
      return window.sessionStorage;
    } catch (storageError) {
      console.error('[apply] sessionStorage is not available', storageError);
      return null;
    }
  }

  function clearFieldErrors() {
    Object.keys(FIELD_INPUTS).forEach(function(key) {
      var input = document.getElementById(FIELD_INPUTS[key]);
      var message = document.getElementById(FIELD_INPUTS[key] + '-error');
      input.removeAttribute('aria-invalid');
      input.classList.remove('border-red-500');
      if (message) { message.textContent = ''; message.classList.add('hidden'); }
    });
    document.getElementById('f-cv-label').classList.remove('border-red-500');
  }

  function showFieldError(key, text) {
    var input = document.getElementById(FIELD_INPUTS[key]);
    var message = document.getElementById(FIELD_INPUTS[key] + '-error');
    input.setAttribute('aria-invalid', 'true');
    if (key === 'cv') document.getElementById('f-cv-label').classList.add('border-red-500');
    else input.classList.add('border-red-500');
    if (message) { message.textContent = text; message.classList.remove('hidden'); }
  }

  function openApply() {
    document.getElementById('apply-form').reset();
    // Restore job ID and title after reset
    document.getElementById('apply-job-id').value = currentJob ? currentJob.Id : '';
    setText('apply-job-title', currentJob ? currentJob.Title : '');
    document.getElementById('apply-form').classList.remove('hidden');
    document.getElementById('apply-success').classList.add('hidden');
    document.getElementById('apply-error').classList.add('hidden');
    clearFieldErrors();
    var btn = document.getElementById('apply-submit');
    btn.disabled    = false;
    btn.textContent = 'Submit Application';
    document.getElementById('f-cv-label-text').textContent = 'Click to upload or drag & drop';
    document.getElementById('f-terms').checked    = false;
    document.getElementById('f-relocate').checked = false;
    parsedSkills = [];
    document.getElementById('f-skills-tags').replaceChildren();
    document.getElementById('f-skill-input').value = '';
    document.getElementById('f-cv-parsing').classList.add('hidden');
    document.getElementById('apply-modal').classList.add('open');
  }

  function closeApply() {
    document.getElementById('apply-modal').classList.remove('open');
  }

  // ── 8. CV upload → auto-fill ────────────────────────────────────────────── //
  // Skills come from the uploaded CV, so they are built as nodes, never as HTML.
  function renderSkillTags() {
    var container = document.getElementById('f-skills-tags');
    container.replaceChildren.apply(container, parsedSkills.map(function(skill) {
      var button = makeEl('button', 'inline-flex items-center gap-1.5 text-xs px-3 py-1 rounded-full font-medium tag-skill hover:opacity-75 transition-opacity', skill);
      button.type  = 'button';
      button.title = 'Remove';
      button.insertAdjacentHTML('beforeend',
        '<svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">'
        + '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M6 18L18 6M6 6l12 12"/>'
        + '</svg>');
      button.addEventListener('click', function() { removeSkill(skill); });
      return button;
    }));
  }

  document.getElementById('f-cv').addEventListener('change', function () {
    var file = this.files && this.files[0];
    if (!file) return;

    document.getElementById('f-cv-label-text').textContent = file.name;
    clearFieldError('cv');

    // A file the server would refuse is neither parsed nor sent.
    var cvError = ApplyRules.validateCvFile(file);
    if (cvError) {
      showFieldError('cv', cvError);
      return;
    }

    var cvParseUrl = CONFIG.apply.cvParseUrl;
    if (!cvParseUrl) return; // dev mode — skip parse

    document.getElementById('f-cv-parsing').classList.remove('hidden');

    var fd = new FormData();
    fd.append('file', file);

    fetch(cvParseUrl, { method: 'POST', body: fd })
      .then(function(res) {
        if (!res.ok) throw new Error('CV parse answered ' + res.status);
        return res.json();
      })
      .then(function(data) {
        var p = data.parsed || {};
        var fFirst    = document.getElementById('f-first');
        var fLast     = document.getElementById('f-last');
        var fEmail    = document.getElementById('f-email');
        var fPhone    = document.getElementById('f-phone');
        var fPosition = document.getElementById('f-position');
        var fCompany  = document.getElementById('f-company');
        var fCity     = document.getElementById('f-city');
        var fCountry  = document.getElementById('f-country');
        var fYoe      = document.getElementById('f-yoe');
        var fLinkedin = document.getElementById('f-linkedin');
        if (!fFirst.value    && p.FirstName)         fFirst.value    = p.FirstName;
        if (!fLast.value     && p.LastName)          fLast.value     = p.LastName;
        if (!fEmail.value    && p.Email)             fEmail.value    = p.Email;
        if (!fPhone.value    && p.Phone)             fPhone.value    = p.Phone;
        if (!fPosition.value && p.CurrentJobTitle)   fPosition.value = p.CurrentJobTitle;
        if (!fCompany.value  && p.CurrentCompany)    fCompany.value  = p.CurrentCompany;
        if (!fCity.value     && p.City)              fCity.value     = p.City;
        if (!fCountry.value  && p.Country)           fCountry.value  = p.Country;
        if (!fYoe.value      && p.YearsOfExperience) fYoe.value      = p.YearsOfExperience;
        if (!fLinkedin.value && p.LinkedInUrl)       fLinkedin.value = p.LinkedInUrl;
        if (p.Skills && p.Skills.length) {
          parsedSkills = p.Skills.slice();
          renderSkillTags();
        }
      })
      .catch(function(parseError) {
        // Not shown: the candidate fills the fields by hand.
        console.error('[apply] CV parse failed', parseError);
      })
      .finally(function() {
        document.getElementById('f-cv-parsing').classList.add('hidden');
      });
  });

  function clearFieldError(key) {
    var input = document.getElementById(FIELD_INPUTS[key]);
    var message = document.getElementById(FIELD_INPUTS[key] + '-error');
    input.removeAttribute('aria-invalid');
    input.classList.remove('border-red-500');
    if (key === 'cv') document.getElementById('f-cv-label').classList.remove('border-red-500');
    if (message) { message.textContent = ''; message.classList.add('hidden'); }
  }

  // ── 9. Form submit ──────────────────────────────────────────────────────── //
  // A refused request: which call failed, its status (0 = no answer) and its JSON body.
  function ApplyRequestError(step, status, body) {
    this.step   = step;
    this.status = status;
    this.body   = body || {};
  }

  function readJsonOrEmpty(res) {
    return res.json().catch(function(parseError) {
      console.error('[apply] response body is not JSON', res.status, parseError);
      return {};
    });
  }

  function postOrThrow(step, url, init) {
    return fetch(url, init)
      .catch(function(networkError) {
        console.error('[apply] ' + step + ' request failed', networkError);
        throw new ApplyRequestError(step, 0, {});
      })
      .then(function(res) {
        return readJsonOrEmpty(res).then(function(body) {
          if (!res.ok) throw new ApplyRequestError(step, res.status, body);
          return body;
        });
      });
  }

  document.getElementById('apply-form').addEventListener('submit', function(e) {
    e.preventDefault();
    var btn = document.getElementById('apply-submit');
    document.getElementById('apply-error').classList.add('hidden');
    clearFieldErrors();

    var jobId     = document.getElementById('apply-job-id').value;
    var firstName = document.getElementById('f-first').value.trim();
    var lastName  = document.getElementById('f-last').value.trim();
    var email     = document.getElementById('f-email').value.trim();
    var phone     = document.getElementById('f-phone').value.trim();
    var position  = document.getElementById('f-position').value.trim();
    var company   = document.getElementById('f-company').value.trim();
    var city      = document.getElementById('f-city').value.trim();
    var country   = document.getElementById('f-country').value.trim();
    var yoe       = document.getElementById('f-yoe').value.trim();
    var linkedin  = document.getElementById('f-linkedin').value.trim();
    var remotePreference  = '';
    var willingToRelocate = document.getElementById('f-relocate').checked;
    var cvFile    = document.getElementById('f-cv').files && document.getElementById('f-cv').files[0];
    var termsChecked = document.getElementById('f-terms').checked;

    function showSuccess() {
      document.getElementById('apply-form').classList.add('hidden');
      document.getElementById('apply-success').classList.remove('hidden');
    }
    function showError(msg) {
      btn.disabled    = false;
      btn.textContent = 'Submit Application';
      var el = document.getElementById('apply-error');
      el.textContent = msg;
      el.classList.remove('hidden');
    }

    var errors = ApplyRules.validateApplication({
      first: firstName, last: lastName, email: email, phone: phone,
      linkedin: linkedin, yoe: yoe, cv: cvFile || null, terms: termsChecked,
    });
    var errorKeys = Object.keys(errors);
    if (errorKeys.length) {
      errorKeys.forEach(function(key) { showFieldError(key, errors[key]); });
      showError(errorKeys.length === 1 && errors.terms ? errors.terms : 'Please check the highlighted fields.');
      document.getElementById(FIELD_INPUTS[errorKeys[0]]).focus();
      return;
    }

    btn.disabled    = true;
    btn.textContent = 'Sending…';

    var urls = CONFIG.apply;

    if (!urls.applicantsUrl || !urls.applicationsUrl) {
      // Demo mode — simulate success without hitting the DB
      setTimeout(showSuccess, 700);
      return;
    }

    function createApplicant() {
      if (cvFile) {
        var fd = new FormData();
        fd.append('file', cvFile);
        fd.append('FirstName', firstName);
        fd.append('LastName', lastName);
        fd.append('Email', email);
        if (phone)    fd.append('Phone',             phone);
        if (position) fd.append('CurrentJobTitle',   position);
        if (company)  fd.append('CurrentCompany',    company);
        if (city)     fd.append('City',              city);
        if (country)  fd.append('Country',           country);
        if (yoe)      fd.append('YearsOfExperience', yoe);
        if (linkedin) fd.append('LinkedInUrl',       linkedin);
        if (remotePreference)  fd.append('Tags',              remotePreference);
        if (willingToRelocate) fd.append('WillingToRelocate', 'true');
        if (parsedSkills.length) fd.append('Skills', JSON.stringify(parsedSkills));
        fd.append('GdprConsentGiven', 'true');

        return postOrThrow('applicant', urls.applicantsUrl + '/import-cv', { method: 'POST', body: fd })
          .then(function(data) { return data.applicant && data.applicant.Id; });
      }

      var applicantPayload = {
        FirstName: firstName,
        LastName:  lastName,
        Email:     email,
        GdprConsentGiven: true,
        GdprConsentDate:  new Date().toISOString(),
      };
      if (phone)                applicantPayload.Phone             = phone;
      if (position)             applicantPayload.CurrentJobTitle   = position;
      if (company)              applicantPayload.CurrentCompany    = company;
      if (city)                 applicantPayload.City              = city;
      if (country)              applicantPayload.Country           = country;
      if (yoe)                  applicantPayload.YearsOfExperience = parseInt(yoe, 10);
      if (linkedin)             applicantPayload.LinkedInUrl       = linkedin;
      if (remotePreference)     applicantPayload.Tags              = remotePreference;
      if (willingToRelocate)    applicantPayload.WillingToRelocate = true;
      if (parsedSkills.length)  applicantPayload.Skills            = parsedSkills.slice();

      return postOrThrow('applicant', urls.applicantsUrl, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify(applicantPayload),
      }).then(function(data) { return data.Id; });
    }

    // Step 1: create the applicant, or reuse the one a failed earlier attempt already created.
    var knownApplicantId = applicantMemory.get(email);
    var applicantPromise = knownApplicantId
      ? Promise.resolve(knownApplicantId)
      : createApplicant().then(function(id) {
          if (!id) throw new ApplyRequestError('applicant', 500, {});
          applicantMemory.set(email, id);
          return id;
        });

    applicantPromise
      .then(function(applicantId) {
        // Step 2: create the application.
        return postOrThrow('application', urls.applicationsUrl, {
          method:  'POST',
          headers: { 'Content-Type': 'application/json' },
          body:    JSON.stringify({ JobId: jobId, ApplicantId: applicantId }),
        });
      })
      .then(function() {
        applicantMemory.clear();
        showSuccess();
      })
      .catch(function(err) {
        var refused = err instanceof ApplyRequestError ? err : new ApplyRequestError('application', -1, {});
        console.error('[apply] submission failed', { step: refused.step, status: refused.status, error: err });
        // The remembered applicant is gone or refused, so the next attempt must create a new one.
        var refusedApplicant = refused.status === 400 && /^applicantid$/i.test(String(refused.body.field || ''));
        if (refused.step === 'application' && (refused.status === 404 || refusedApplicant)) applicantMemory.clear();
        var described = ApplyRules.describeApplyError(refused.step, refused.status, refused.body);
        if (described.field) showFieldError(described.field, described.fieldMessage);
        showError(described.message);
      });
  });

  // ── 10. Event listeners ──────────────────────────────────────────────────── //
  var applyModal = document.getElementById('apply-modal');
  var pointerStartedOutside = false;
  applyModal.addEventListener('pointerdown', function(e) {
    pointerStartedOutside = e.button === 0 && e.target === this;
  });
  applyModal.addEventListener('pointerup', function(e) {
    if (pointerStartedOutside && e.button === 0 && e.target === this) closeApply();
    pointerStartedOutside = false;
  });
  applyModal.addEventListener('pointercancel', function() {
    pointerStartedOutside = false;
  });
  document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape') closeApply();
  });

  function removeSkill(skill) {
    parsedSkills = parsedSkills.filter(function(s) { return s !== skill; });
    renderSkillTags();
  }
  function addSkill() {
    var input = document.getElementById('f-skill-input');
    var val = input.value.trim();
    if (!val) return;
    // support comma-separated entry
    val.split(',').forEach(function(s) {
      s = s.trim();
      if (s && !parsedSkills.includes(s)) parsedSkills.push(s);
    });
    input.value = '';
    renderSkillTags();
  }
  document.getElementById('f-skill-input').addEventListener('keydown', function(e) {
    if (e.key === 'Enter') { e.preventDefault(); addSkill(); }
  });

  window.JS = { openApply: openApply, closeApply: closeApply, removeSkill: removeSkill, addSkill: addSkill };

})();
