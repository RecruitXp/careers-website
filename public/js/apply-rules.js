'use strict';

// Apply-form rules: the applicant limits RecruitXp stores (applicants table and the CV formats
// applicant-service and file-service accept), the friendly text for a refused request, and the
// memory that lets a retry reuse an applicant already created. Loaded as a plain script in the
// browser (window.ApplyRules) and required by apply-rules.test.js under node.
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ApplyRules = api;
})(this, function () {
  var LIMITS = { name: 100, email: 255, phone: 50, url: 2048, yearsOfExperience: 50, cvBytes: 5 * 1024 * 1024 };
  var CV_EXTENSIONS = ['.pdf', '.doc', '.docx'];
  var EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  // The server names the property it refused; the form names its inputs.
  var SERVER_FIELDS = {
    firstname: 'first',
    lastname: 'last',
    email: 'email',
    phone: 'phone',
    linkedinurl: 'linkedin',
    yearsofexperience: 'yoe',
    file: 'cv',
    cv: 'cv',
  };

  var MESSAGES = {
    required: 'This field is required.',
    tooLong: function (max) { return 'Please use at most ' + max + ' characters.'; },
    email: 'Please enter a valid email address.',
    linkedin: 'Please enter the full address, starting with https://.',
    yoe: 'Please enter a whole number between 0 and ' + LIMITS.yearsOfExperience + '.',
    cvType: 'Please upload your CV as a PDF, DOC or DOCX file.',
    cvSize: 'Your CV is larger than 5 MB. Please upload a smaller file.',
    terms: 'Please accept the Terms & Conditions to continue.',
    refusedField: 'This value was not accepted. Please check it.',
  };

  function checkText(errors, key, value, max, required) {
    if (!value) {
      if (required) errors[key] = MESSAGES.required;
      return;
    }
    if (value.length > max) errors[key] = MESSAGES.tooLong(max);
  }

  function isHttpsUrl(value) {
    try {
      return new URL(value).protocol === 'https:';
    } catch (parseError) {
      return false;
    }
  }

  function validateCvFile(file) {
    if (!file) return null;
    var name = String(file.name || '').toLowerCase();
    var ok = CV_EXTENSIONS.some(function (extension) { return name.endsWith(extension); });
    if (!ok) return MESSAGES.cvType;
    if (file.size > LIMITS.cvBytes) return MESSAGES.cvSize;
    return null;
  }

  // values: trimmed strings for first, last, email, phone, linkedin, yoe; cv is a File or null;
  // terms is a boolean. Returns { inputKey: message }.
  function validateApplication(values) {
    var errors = {};
    checkText(errors, 'first', values.first, LIMITS.name, true);
    checkText(errors, 'last', values.last, LIMITS.name, true);
    checkText(errors, 'email', values.email, LIMITS.email, true);
    if (!errors.email && !EMAIL_PATTERN.test(values.email)) errors.email = MESSAGES.email;
    checkText(errors, 'phone', values.phone, LIMITS.phone, true);
    if (values.linkedin) {
      if (values.linkedin.length > LIMITS.url) errors.linkedin = MESSAGES.tooLong(LIMITS.url);
      else if (!isHttpsUrl(values.linkedin)) errors.linkedin = MESSAGES.linkedin;
    }
    if (values.yoe) {
      var years = Number(values.yoe);
      if (!Number.isInteger(years) || years < 0 || years > LIMITS.yearsOfExperience) errors.yoe = MESSAGES.yoe;
    }
    var cvError = validateCvFile(values.cv);
    if (cvError) errors.cv = cvError;
    if (!values.terms) errors.terms = MESSAGES.terms;
    return errors;
  }

  // step is 'applicant' or 'application'; status 0 means the request never got an answer. The
  // server's own text is never shown: it is written for developers and a 5xx may carry internals.
  function describeApplyError(step, status, body) {
    var serverField = body && typeof body.field === 'string' ? body.field.toLowerCase() : '';
    var field = SERVER_FIELDS[serverField];
    if (status === 0) return { message: 'We could not reach our server. Please check your connection and try again.' };
    if (status === 400 && field) return { field: field, fieldMessage: MESSAGES.refusedField, message: 'Please check the highlighted field.' };
    if (status === 400) return { message: 'Some of your details were not accepted. Please check the form and try again.' };
    if (status === 409 && step === 'application') return { message: 'You have already applied for this position.' };
    if (status === 409) return { message: 'We already have a profile with these details. Please contact us directly to apply.' };
    if (status === 413) return { field: 'cv', fieldMessage: MESSAGES.cvSize, message: MESSAGES.cvSize };
    if (status === 415) return { field: 'cv', fieldMessage: MESSAGES.cvType, message: MESSAGES.cvType };
    if (status === 422) return { message: 'Please fill in your name and email address.' };
    if (status === 429) return { message: 'Too many attempts. Please wait a moment and try again.' };
    return { message: 'Something went wrong on our side. Please try again in a few minutes or contact us directly.' };
  }

  // Creating the applicant and the application are two requests. When the second fails, the
  // applicant already exists, so a retry must reuse it instead of creating a second one. The id
  // is kept for the browser tab's session, tied to the email it was created with.
  var STORAGE_KEY = 'recruitxp.careers.pendingApplicant';

  function createApplicantMemory(storage) {
    var fallback = null;

    function read() {
      if (!storage) return fallback;
      try {
        var raw = storage.getItem(STORAGE_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch (storageError) {
        console.error('[apply] cannot read the pending applicant', storageError);
        return fallback;
      }
    }

    function write(entry) {
      fallback = entry;
      if (!storage) return;
      try {
        if (entry) storage.setItem(STORAGE_KEY, JSON.stringify(entry));
        else storage.removeItem(STORAGE_KEY);
      } catch (storageError) {
        console.error('[apply] cannot store the pending applicant', storageError);
      }
    }

    return {
      get: function (email) {
        var entry = read();
        return entry && entry.email === String(email).toLowerCase() ? entry.id : null;
      },
      set: function (email, id) { write({ email: String(email).toLowerCase(), id: id }); },
      clear: function () { write(null); },
    };
  }

  return {
    LIMITS: LIMITS,
    validateApplication: validateApplication,
    validateCvFile: validateCvFile,
    describeApplyError: describeApplyError,
    createApplicantMemory: createApplicantMemory,
  };
});
