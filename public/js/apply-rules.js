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
  var LIMITS = { name: 100, email: 255, phone: 50, url: 2048, coverLetter: 10000, yearsOfExperience: 50, cvBytes: 5 * 1024 * 1024 };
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
    coverletter: 'cover',
    file: 'cv',
    cv: 'cv',
    gdprconsentgiven: 'terms',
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
    checkText(errors, 'cover', values.cover, LIMITS.coverLetter, false);
    var cvError = validateCvFile(values.cv);
    if (cvError) errors.cv = cvError;
    if (!values.terms) errors.terms = MESSAGES.terms;
    return errors;
  }

  // The text fields of the request as [name, value] pairs; an empty optional field is left out.
  function applicationFields(values) {
    var optional = [
      ['CurrentJobTitle', values.position],
      ['CurrentCompany', values.company],
      ['City', values.city],
      ['Country', values.country],
      ['YearsOfExperience', values.yoe],
      ['LinkedInUrl', values.linkedin],
      ['CoverLetter', values.cover],
      ['WillingToRelocate', values.relocate ? 'true' : ''],
      ['Skills', values.skills && values.skills.length ? JSON.stringify(values.skills) : ''],
    ];
    return [
      ['JobId', values.jobId],
      ['FirstName', values.first],
      ['LastName', values.last],
      ['Email', values.email],
      ['Phone', values.phone],
    ].concat(optional.filter(function (field) { return field[1]; }), [['GdprConsentGiven', 'true']]);
  }

  // status 0 means the request never got an answer. The
  // server's own text is never shown: it is written for developers and a 5xx may carry internals.
  function describeApplyError(status, body) {
    var serverField = body && typeof body.field === 'string' ? body.field.toLowerCase() : '';
    var field = SERVER_FIELDS[serverField];
    if (status === 0) return { message: 'We could not reach our server. Please check your connection and try again.' };
    if (status === 400 && field) return { field: field, fieldMessage: MESSAGES.refusedField, message: 'Please check the highlighted field.' };
    if (status === 400) return { message: 'Some of your details were not accepted. Please check the form and try again.' };
    if (status === 409 && serverField === 'jobid') return { message: 'This position is no longer accepting applications.' };
    if (status === 409) return { message: 'We could not accept this application. Please contact us directly to apply.' };
    if (status === 413) return { field: 'cv', fieldMessage: MESSAGES.cvSize, message: MESSAGES.cvSize };
    if (status === 415) return { field: 'cv', fieldMessage: MESSAGES.cvType, message: MESSAGES.cvType };
    if (status === 422) return { message: 'Please fill in your name and email address.' };
    if (status === 429) return { message: 'Too many attempts. Please wait a moment and try again.' };
    return { message: 'Something went wrong on our side. Please try again in a few minutes or contact us directly.' };
  }

  return {
    LIMITS: LIMITS,
    validateApplication: validateApplication,
    validateCvFile: validateCvFile,
    applicationFields: applicationFields,
    describeApplyError: describeApplyError,
  };
});
