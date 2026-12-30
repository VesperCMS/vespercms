/*
 * `@vespercms/core/forms`: what `<Form>`, its script, the dev API and the
 * cloud share (spec §6.13, §7.6). It runs in the browser too, so it stays
 * small: the build's diagnostics live in the main entry, beside the manifest.
 */
export * from './types.ts';
export {
  TEXTAREA_CAP,
  TEXT_CAP,
  answerRequired,
  choicesOf,
  confirmationField,
  fieldName,
  formControl,
  formField,
  formLeaves,
  formTitle,
  optionLabel,
  removedForm,
  type FormControl,
} from './fields.ts';
export {
  DEFAULT_UPLOAD,
  attachment,
  MAX_UPLOAD_COUNT,
  MAX_UPLOAD_MEGABYTES,
  MAX_UPLOAD_TOTAL,
  MEGABYTE,
  UPLOAD_COUNTS,
  UPLOAD_KINDS,
  UPLOAD_SIZES,
  cleanFileName,
  fileSize,
  filesIn,
  formParts,
  hasUploads,
  uploadLimits,
  uploadWords,
  uploadedFiles,
  type PostedFile,
  type UploadKind,
  type UploadLimits,
  type UploadedFile,
} from './uploads.ts';
export {
  MAX_UPLOAD_BODY,
  UploadError,
  isMultipart,
  joined as joinedBytes,
  receiveForm,
  sniffType,
  type ReceivedForm,
  type UploadSink,
} from './receive.ts';
export { readSubmission, type ReadSubmission, type SubmissionInput } from './read.ts';
export { conditionHolds, routeSubmission, valueAt } from './route.ts';
export {
  answerText,
  answersText,
  droppedAnswers,
  submitterAddress,
  echoableFields,
  mergeConfirmation,
  safeToEcho,
  templateIssues,
} from './confirm.ts';
export {
  RETENTION_CHOICES,
  addressesIn,
  checkFormSettings,
  confirmationEmail,
  confirmationRecipient,
  formEmails,
  formStorage,
  withStorage,
  notificationEmail,
  wantsCopy,
  withEmails,
  type SettingsCheck,
} from './settings.ts';
export {
  RULE_OPERATOR_WORDS,
  SUBMISSION_STATUS_WORDS,
  answerRows,
  csvCell,
  ruleSentence,
  searchText,
  searchWords,
  submissionsCsv,
  type AnswerRow,
} from './inbox.ts';
export {
  FORM_STRINGS,
  escapeHtml,
  fieldId,
  formHtml,
  formPage,
  formId,
  targetId,
  type FormHtmlOptions,
  type FormStrings,
} from './html.ts';
export {
  FORM_STATUS,
  MAX_FORM_BODY,
  backAddress,
  pageOrigin,
  sentAddress,
  wantsJson,
} from './answer.ts';
export {
  FORM_FEATURES,
  QUESTION_KINDS,
  activeCheck,
  canBeRequired,
  checkMessage,
  checkWords,
  checksOf,
  formFileData,
  formFileIssues,
  formOfFile,
  formOfPath,
  formPath,
  formShapeIssues,
  hasChoices,
  kindLabel,
  nameFrom,
  readFormFile,
  type FormFile,
  type FormQuestion,
  type QuestionCheck,
  type QuestionCondition,
  type QuestionKind,
} from './file.ts';
