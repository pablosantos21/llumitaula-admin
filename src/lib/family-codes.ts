export const MIN_SCHOOL_CODE_LENGTH = 4;
export const MAX_SCHOOL_CODE_LENGTH = 32;
export const SCHOOL_CODE_PATTERN = /^[A-Z0-9]+(-[A-Z0-9]+)*$/;

export const MIN_INVITATION_TTL_DAYS = 7;
export const MAX_INVITATION_TTL_DAYS = 30;
export const DEFAULT_INVITATION_TTL_DAYS = 14;

export const PERSONAL_CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

export type InvitationStatus = 'pending' | 'consumed' | 'revoked' | 'expired';

export interface ChildFamilySummary {
    child_id: string;
    linked_parents_count: number;
    pending_invitations_count: number;
    consumed_invitations_count: number;
}

/** Normalize a school registration code by trimming whitespace and uppercasing. */
export function normalizeSchoolCode(raw: string): string {
    return raw.trim().toUpperCase();
}

/** Validate a school registration code against the DB format constraint. */
export function validateSchoolCode(raw: string): string | null {
    const normalized = normalizeSchoolCode(raw);
    if (!normalized) {
        return 'Introduce un código para el colegio.';
    }
    if (normalized.length < MIN_SCHOOL_CODE_LENGTH || normalized.length > MAX_SCHOOL_CODE_LENGTH) {
        return `El código debe tener entre ${MIN_SCHOOL_CODE_LENGTH} y ${MAX_SCHOOL_CODE_LENGTH} caracteres.`;
    }
    if (!SCHOOL_CODE_PATTERN.test(normalized)) {
        return 'Usa solo letras (A-Z), números (0-9) y guiones simples (ej. CEIP-SOL-26).';
    }
    return null;
}

/** Validate invitation TTL (7-30 days). */
export function validateInvitationTtlDays(days: number): string | null {
    if (!Number.isInteger(days) || days < MIN_INVITATION_TTL_DAYS || days > MAX_INVITATION_TTL_DAYS) {
        return `La caducidad debe estar entre ${MIN_INVITATION_TTL_DAYS} y ${MAX_INVITATION_TTL_DAYS} días.`;
    }
    return null;
}

/** Validate tutor/invitation slot label (1-40 chars). */
export function validateSlotLabel(raw: string): string | null {
    const trimmed = raw.trim();
    if (!trimmed) {
        return 'Indica la plaza o tutor (ej. Tutor 1).';
    }
    if (trimmed.length > 40) {
        return 'La etiqueta de invitación no puede superar 40 caracteres.';
    }
    return null;
}

/** Suggest the next tutor slot label based on existing invitations. */
export function suggestNextSlotLabel(
    invitations: ReadonlyArray<{ slot_label: string }>,
): string {
    const used = new Set(invitations.map(item => item.slot_label.trim().toLowerCase()));
    if (!used.has('tutor 1')) return 'Tutor 1';
    if (!used.has('tutor 2')) return 'Tutor 2';
    for (let index = 3; index <= 10; index += 1) {
        const candidate = `Tutor ${index}`;
        if (!used.has(candidate.toLowerCase())) return candidate;
    }
    return 'Tutor 1';
}

/** Format an individual SMS message containing ONLY the personal code (never the school code). */
export function formatPersonalSmsMessage(params: {
    childFirstName: string;
    slotLabel: string;
    personalCode: string;
    expiresAt: string;
}): string {
    const expiryDate = new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium' }).format(
        new Date(params.expiresAt),
    );
    const firstName = params.childFirstName.trim() || 'tu hijo/a';
    return (
        `Llum i Taula: tu código personal (${params.slotLabel}) para vincular a ${firstName} es ` +
        `${params.personalCode} (válido hasta ${expiryDate}). ` +
        `Úsalo junto con el código general del centro que enviamos por separado.`
    );
}

/** Format a general school announcement containing ONLY the school code (never personal codes). */
export function formatSchoolCodeNotice(params: {
    schoolName: string;
    schoolCode: string;
}): string {
    const center = params.schoolName.trim() || 'el centro';
    return (
        `Código del centro para familias (${center}): ${params.schoolCode}. ` +
        `Para completar el alta necesitarás también el código personal de un solo uso que recibirás por separado.`
    );
}

/** Map invitation status (and post-redemption link revocation) to Spanish UI label & badge variant. */
export function getInvitationStatusMeta(
    status: InvitationStatus,
    linkRevokedAt?: string | null,
): { label: string; variant: 'info' | 'success' | 'error' | 'default' } {
    if (status === 'consumed') {
        if (linkRevokedAt) {
            return { label: 'Canjeado · acceso revocado', variant: 'error' };
        }
        return { label: 'Canjeado', variant: 'success' };
    }
    if (status === 'pending') {
        return { label: 'Pendiente', variant: 'info' };
    }
    if (status === 'revoked') {
        return { label: 'Revocado', variant: 'error' };
    }
    return { label: 'Caducado', variant: 'default' };
}

/** Build a compact summary label for the Children table row. */
export function summarizeChildFamilyAccess(summary?: ChildFamilySummary): string {
    if (!summary) return 'Sin accesos';
    const parts: string[] = [];
    if (summary.linked_parents_count > 0) {
        parts.push(
            summary.linked_parents_count === 1
                ? '1 vinculada'
                : `${summary.linked_parents_count} vinculadas`,
        );
    }
    if (summary.pending_invitations_count > 0) {
        parts.push(
            summary.pending_invitations_count === 1
                ? '1 pendiente'
                : `${summary.pending_invitations_count} pendientes`,
        );
    }
    return parts.length > 0 ? parts.join(' · ') : 'Sin accesos';
}
