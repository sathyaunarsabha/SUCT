import { randomUUID } from 'node:crypto';

/**
 * Service-task handlers and condition helpers available to BPMN processes.
 *
 * A serviceTask whose `implementation` is set to
 * `${environment.services.notifyApplicant}` will call the function below.
 *
 * Signature: (scope, callback) => callback(err, result)
 * `scope.environment.variables` holds the live process variables.
 *
 * A sequence-flow condition can reference a function without parentheses,
 * `${environment.services.decisionIs(...)}`, with arguments resolved by
 * bpmn-engine's expression handler.
 */
export const services = {
  notifyApplicant(scope, callback) {
    const variables = scope.environment?.variables ?? {};
    const member = variables.memberName || 'member';
    const programme = variables.programme || 'the programme';

    // Replace with email / SMS / ERP integration.
    console.log(`[service] approval notice queued for ${member} (${programme})`);

    callback(null, {
      sent: true,
      channel: 'email',
      to: member,
      programme,
      at: new Date().toISOString(),
    });
  },

  /**
   * Compare a decision carried by a BPMN data object with an expected value.
   * Used by Thulir gateways so the model keeps readable string outcomes while
   * conditions remain engine-safe (no JavaScript operators).
   */
  decisionIs(actual, expected) {
    return actual === expected;
  },

  /**
   * Idempotent stand-in for creating the Keycloak member, thulir_id and
   * THULIR_STUDENT role at enrolment. Replace with the identity-service call.
   */
  provisionThulirStudent(scope, callback) {
    const variables = scope.environment?.variables ?? {};
    const memberId = variables.memberId || randomUUID();
    const thulirId = variables.thulirId || `TLR-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`;

    variables.memberId = memberId;
    variables.thulirId = thulirId;
    variables.enrolmentProvisionedAt = new Date().toISOString();

    console.log(`[service] provisioned Thulir student ${thulirId} (member ${memberId})`);
    callback(null, { memberId, thulirId, role: 'THULIR_STUDENT' });
  },

  /**
   * Stand-in for the NotificationService rejection event.
   */
  notifyThulirApplicant(scope, callback) {
    const variables = scope.environment?.variables ?? {};
    const applicationNo = variables.applicationNo || 'unknown application';
    console.log(`[service] Thulir applicant notice queued for ${applicationNo}`);
    callback(null, { sent: true, applicationNo, at: new Date().toISOString() });
  },

  /**
   * Called only when a gateway receives an unexpected decision value and the
   * API validation was bypassed. This is an exception path, never a rejection.
   */
  flagThulirDecisionException(scope, callback) {
    const variables = scope.environment?.variables ?? {};
    const applicationNo = variables.applicationNo || 'unknown application';
    console.error(`[service] invalid Thulir decision for ${applicationNo}; manual intervention required`);
    callback(null, { flagged: true, applicationNo, at: new Date().toISOString() });
  },

  /**
   * Non-interrupting On Hold follow-up reminder. The application stays on hold;
   * this only records that the SLA/follow-up reminder was sent.
   */
  remindThulirHold(scope, callback) {
    const variables = scope.environment?.variables ?? {};
    const applicationNo = variables.applicationNo || 'unknown application';
    console.log(`[service] On Hold follow-up reminder queued for ${applicationNo}`);
    callback(null, {
      sent: true,
      applicationNo,
      followUpDate: variables.holdFollowUpDate || null,
      at: new Date().toISOString(),
    });
  },

  notifyThulirSubmitted(scope, callback) {
    const variables = scope.environment?.variables ?? {};
    const applicationNo = variables.applicationNo || 'unknown application';
    console.log(`[service] Thulir submission acknowledgement queued for ${applicationNo}`);
    callback(null, { sent: true, stage: 'Submitted', applicationNo, at: new Date().toISOString() });
  },

  notifyThulirCorrectionRequested(scope, callback) {
    const variables = scope.environment?.variables ?? {};
    const applicationNo = variables.applicationNo || 'unknown application';
    console.log(`[service] Thulir correction request queued for ${applicationNo}`);
    callback(null, {
      sent: true,
      stage: 'CorrectionRequested',
      applicationNo,
      comments: variables.correctionComments || null,
      at: new Date().toISOString(),
    });
  },

  dispatchFieldVisitLinks(scope, callback) {
    const variables = scope.environment?.variables ?? {};
    const applicationNo = variables.applicationNo || 'unknown application';
    console.log(`[service] Thulir field-visit links dispatched for ${applicationNo}`);
    callback(null, { dispatched: true, applicationNo, at: new Date().toISOString() });
  },

  notifyThulirInterviewScheduled(scope, callback) {
    const variables = scope.environment?.variables ?? {};
    const applicationNo = variables.applicationNo || 'unknown application';
    console.log(`[service] Thulir interview schedule notice queued for ${applicationNo}`);
    callback(null, { sent: true, stage: 'InterviewScheduled', applicationNo, at: new Date().toISOString() });
  },

  notifyTrusteeRecommendationPending(scope, callback) {
    const variables = scope.environment?.variables ?? {};
    const applicationNo = variables.applicationNo || 'unknown application';
    console.log(`[service] Trustee recommendation notice queued for ${applicationNo}`);
    callback(null, { sent: true, stage: 'Recommended', applicationNo, at: new Date().toISOString() });
  },

  notifyThulirOfferSent(scope, callback) {
    const variables = scope.environment?.variables ?? {};
    const applicationNo = variables.applicationNo || 'unknown application';
    console.log(`[service] Thulir offer notice queued for ${applicationNo}`);
    callback(null, { sent: true, stage: 'OfferSent', applicationNo, at: new Date().toISOString() });
  },

  sendThulirSlaReminder(scope, callback) {
    const variables = scope.environment?.variables ?? {};
    const applicationNo = variables.applicationNo || 'unknown application';
    console.log(`[service] Thulir SLA reminder queued for ${applicationNo}`);
    callback(null, { sent: true, type: 'SLA', applicationNo, at: new Date().toISOString() });
  },
};
