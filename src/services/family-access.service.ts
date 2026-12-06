import { supabase } from '../lib/supabase';
import type { ChildFamilySummary, InvitationStatus } from '../lib/family-codes';

export interface SchoolRegistrationCode {
    school_id: string;
    code: string;
    active: boolean;
    created_at: string;
    updated_at: string;
    rotated_at: string;
}

export interface ParentInvitation {
    id: string;
    school_id: string;
    child_id: string;
    slot_label: string;
    status: InvitationStatus;
    expires_at: string;
    created_at: string;
    consumed_at: string | null;
    consumed_by_email: string | null;
    revoked_at: string | null;
    link_revoked_at: string | null;
}

export interface IssuedParentInvitation {
    id: string;
    school_id: string;
    child_id: string;
    slot_label: string;
    code: string;
    status: InvitationStatus;
    expires_at: string;
    created_at: string;
    invalidated_count: number;
}

export interface LinkedParent {
    parent_id: string;
    email: string | null;
    full_name: string | null;
    active: boolean;
    email_confirmed_at: string | null;
    invitation_slot_label: string | null;
    linked_at: string | null;
}

export interface ChildFamilyAccess {
    invitations: ParentInvitation[];
    linked_parents: LinkedParent[];
}

export const FamilyAccessService = {
    getSchoolCode: async (schoolId: string): Promise<SchoolRegistrationCode | null> => {
        const { data, error } = await supabase.rpc('get_school_registration_code', {
            p_school_id: schoolId,
        });

        if (error) throw new Error(error.message);
        const rows = (data as SchoolRegistrationCode[] | null) ?? [];
        return rows[0] ?? null;
    },

    upsertSchoolCode: async (
        schoolId: string,
        code: string | null,
        active = true,
    ): Promise<SchoolRegistrationCode> => {
        const { data, error } = await supabase.rpc('upsert_school_registration_code', {
            p_school_id: schoolId,
            p_code: code,
            p_active: active,
        });

        if (error) {
            if (error.code === '23505') {
                throw new Error('Ese código ya está asignado a otro colegio. Elige uno distinto.');
            }
            throw new Error(error.message);
        }

        const rows = (data as SchoolRegistrationCode[] | null) ?? [];
        if (!rows[0]) {
            throw new Error('No se pudo guardar el código del colegio.');
        }
        return rows[0];
    },

    setSchoolCodeActive: async (
        schoolId: string,
        active: boolean,
    ): Promise<SchoolRegistrationCode> => {
        const { data, error } = await supabase.rpc('set_school_registration_code_active', {
            p_school_id: schoolId,
            p_active: active,
        });

        if (error) throw new Error(error.message);
        const rows = (data as SchoolRegistrationCode[] | null) ?? [];
        if (!rows[0]) {
            throw new Error('No se pudo actualizar el estado del código del colegio.');
        }
        return rows[0];
    },

    getSchoolChildrenFamilySummary: async (
        schoolId: string,
    ): Promise<ChildFamilySummary[]> => {
        const { data, error } = await supabase.rpc('get_school_children_family_summary', {
            p_school_id: schoolId,
        });

        if (error) throw new Error(error.message);
        return (data as ChildFamilySummary[] | null) ?? [];
    },

    getChildFamilyAccess: async (childId: string): Promise<ChildFamilyAccess> => {
        const { data, error } = await supabase.rpc('get_child_family_access', {
            p_child_id: childId,
        });

        if (error) throw new Error(error.message);
        const payload = (data as ChildFamilyAccess | null) ?? {
            invitations: [],
            linked_parents: [],
        };
        return {
            invitations: payload.invitations ?? [],
            linked_parents: payload.linked_parents ?? [],
        };
    },

    issueParentInvitation: async (
        childId: string,
        slotLabel: string,
        ttlDays: number,
    ): Promise<IssuedParentInvitation> => {
        const { data, error } = await supabase.rpc('issue_parent_invitation', {
            p_child_id: childId,
            p_slot_label: slotLabel.trim(),
            p_ttl_days: ttlDays,
        });

        if (error) throw new Error(error.message);
        const rows = (data as IssuedParentInvitation[] | null) ?? [];
        if (!rows[0]) {
            throw new Error('No se pudo emitir la invitación personal.');
        }
        return rows[0];
    },

    revokeParentInvitation: async (
        invitationId: string,
    ): Promise<{ id: string; status: InvitationStatus; revoked_at: string | null }> => {
        const { data, error } = await supabase.rpc('revoke_parent_invitation', {
            p_invitation_id: invitationId,
        });

        if (error) throw new Error(error.message);
        const rows = (data as { id: string; status: InvitationStatus; revoked_at: string | null }[] | null) ?? [];
        if (!rows[0]) {
            throw new Error('No se pudo revocar la invitación.');
        }
        return rows[0];
    },

    revokeParentChildLink: async (childId: string, parentId: string): Promise<void> => {
        const { error } = await supabase.rpc('revoke_parent_child_link', {
            p_child_id: childId,
            p_parent_id: parentId,
        });

        if (error) throw new Error(error.message);
    },
};
