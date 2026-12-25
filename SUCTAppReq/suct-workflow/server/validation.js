/**
 * Decision validation performed before a task signal is sent to the engine.
 *
 * Gateways still have an explicit exception route, but an unexpected value
 * should never reach them in the first place. Reject is always an explicit,
 * validated decision; it is never the gateway default.
 */

export const RESUME_STAGES = [
  'Submitted',
  'ShortListed',
  'FieldVisitScheduled',
  'FieldVisitEvaluated',
  'FieldVisited',
  'InterviewScheduled',
  'Interviewed',
  'Waitlisted',
  'Recommended',
];

const DECISION_RULES = {
  UserTask_Screen: {
    field: 'screenOutcome',
    values: ['shortlist', 'return_for_correction', 'hold', 'withdraw', 'reject'],
  },
  UserTask_ScheduleFieldVisit: {
    field: 'fieldVisitScheduleOutcome',
    values: ['scheduled', 'hold', 'withdraw', 'reject'],
  },
  UserTask_RecordFieldVisit: {
    field: 'fieldVisitRecordOutcome',
    values: ['evaluated', 'hold', 'withdraw', 'reject'],
  },
  UserTask_ReviewFieldVisit: {
    field: 'fieldVisitOutcome',
    values: ['passed', 'hold', 'withdraw', 'reject'],
  },
  UserTask_ScheduleInterview: {
    field: 'interviewScheduleOutcome',
    values: ['scheduled', 'hold', 'withdraw', 'reject'],
  },
  UserTask_RecordInterview: {
    field: 'interviewRecordOutcome',
    values: ['completed', 'hold', 'withdraw', 'reject'],
  },
  UserTask_LeadDecision: {
    field: 'interviewOutcome',
    values: ['recommend', 'waitlist', 'hold', 'withdraw', 'reject'],
  },
  UserTask_WaitlistReview: {
    field: 'waitlistOutcome',
    values: ['recommend', 'hold', 'withdraw', 'reject'],
  },
  UserTask_Approve: {
    field: 'approvalOutcome',
    values: ['approve', 'hold', 'withdraw', 'reject'],
  },
  UserTask_RejectChecker: {
    field: 'rejectCheckerOutcome',
    values: ['confirm_reject', 'return_to_stage'],
  },
  UserTask_OfferAcceptance: { field: 'offerOutcome', values: ['accept', 'decline', 'expire'] },
  UserTask_ApplicationOnHold: {
    field: 'holdAction',
    values: ['resume', 'withdraw', 'reject', 'stay'],
  },
  UserTask_ResolveResumeStage: { field: 'resumeStage', values: RESUME_STAGES },
};

export class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ValidationError';
    this.status = 400;
  }
}

function describe(values) {
  return values.join(', ');
}

/**
 * @param {string} activityId
 * @param {Record<string, unknown>} variables values supplied to completeTask
 * @param {Record<string, unknown>} existing variables already on the instance
 */
export function validateTaskCompletion(activityId, variables = {}, existing = {}) {
  const rule = DECISION_RULES[activityId];
  if (!rule) return;

  const supplied = variables[rule.field];
  if (supplied === undefined) {
    throw new ValidationError(`Completing ${activityId} requires "${rule.field}".`);
  }
  if (!rule.values.includes(supplied)) {
    throw new ValidationError(
      `Invalid ${rule.field} "${supplied}". Expected one of: ${describe(rule.values)}.`
    );
  }

  const requiresResumeStage =
    (activityId === 'UserTask_ApplicationOnHold' && supplied === 'resume') ||
    (activityId === 'UserTask_RejectChecker' && supplied === 'return_to_stage');

  if (requiresResumeStage) {
    const resumeStage = variables.resumeStage ?? existing.resumeStage;
    if (resumeStage === undefined || resumeStage === '') {
      throw new ValidationError('Returning to a stage requires "resumeStage".');
    }
    if (!RESUME_STAGES.includes(resumeStage)) {
      throw new ValidationError(
        `Invalid resumeStage "${resumeStage}". Expected one of: ${describe(RESUME_STAGES)}.`
      );
    }
  }
}
