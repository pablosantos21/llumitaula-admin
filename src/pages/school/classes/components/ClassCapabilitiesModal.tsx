import { Loader2 } from 'lucide-react'
import { Button } from '../../../../components/ui/button'
import { Modal } from '../../../../components/ui/modal'
import { cn } from '../../../../lib/utils'
import {
    CAPABILITY_OPTIONS,
    type CapabilityKey,
    type CapabilitySetting,
} from '../../../../services/capabilities.service'
import type { Class } from '../../../../services/classes.service'

interface ClassCapabilitiesModalProps {
    classItem: Class | null
    capabilitySettings: CapabilitySetting[]
    isSaving: boolean
    mutationError: string | null
    onClose: () => void
    onSetCapability: (classId: string, capability: CapabilityKey, enabled: boolean) => void
    onResetCapability: (classId: string, capability: CapabilityKey) => void
}

export function ClassCapabilitiesModal({
    classItem,
    capabilitySettings,
    isSaving,
    mutationError,
    onClose,
    onSetCapability,
    onResetCapability,
}: ClassCapabilitiesModalProps) {
    return (
        <Modal
            isOpen={!!classItem}
            onClose={() => !isSaving && onClose()}
            title={classItem ? `Capacidades · ${classItem.name}` : 'Capacidades del aula'}
            size="lg"
        >
            {classItem && (
                <div className="space-y-4">
                    {mutationError && (
                        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">
                            {mutationError}
                        </div>
                    )}

                    <p className="text-sm text-gray-500">
                        Sobrescribe los valores del colegio para esta aula o déjalos heredados.
                    </p>

                    {isSaving && (
                        <div className="flex items-center gap-2 text-sm text-primary-700" role="status" aria-live="polite">
                            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                            Guardando cambio de capacidad...
                        </div>
                    )}

                    <div className="space-y-3">
                        {CAPABILITY_OPTIONS.map(option => {
                            const setting = capabilitySettings.find(
                                s => s.class_id === classItem.id && s.capability === option.key,
                            )
                            if (!setting) return null

                            const isInherited = setting.override_value === null
                            const selectedValue = isInherited
                                ? 'inherit'
                                : setting.override_value
                                    ? 'enabled'
                                    : 'disabled'

                            const statusColorClass = isInherited
                                ? 'text-gray-500'
                                : setting.enabled
                                    ? 'text-primary-700'
                                    : 'text-amber-700'

                            return (
                                <div
                                    key={option.key}
                                    className={cn(
                                        'rounded-lg border p-3.5',
                                        !isInherited
                                            ? 'border-primary-200 bg-primary-50/30'
                                            : 'border-gray-200 bg-gray-50/60',
                                    )}
                                >
                                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                        <div>
                                            <p className="text-sm font-medium text-gray-900">{option.label}</p>
                                            <p className="mt-0.5 text-xs text-gray-500">{option.description}</p>
                                            <p className={cn('mt-1.5 text-xs font-medium', statusColorClass)}>
                                                {isInherited ? 'Heredada del colegio' : 'Configuración propia del aula'}
                                                {' · '}
                                                {setting.enabled ? 'Habilitada' : 'Deshabilitada'}
                                            </p>
                                        </div>
                                        <div className="mt-3 flex flex-wrap items-center gap-2 sm:mt-0 sm:shrink-0">
                                            <select
                                                aria-label={`${option.label} en ${classItem.name}`}
                                                className="h-8 rounded-md border border-gray-300 bg-white px-2 text-xs text-gray-700"
                                                value={selectedValue}
                                                disabled={isSaving}
                                                onChange={event => {
                                                    if (event.target.value === 'inherit') {
                                                        onResetCapability(classItem.id, option.key)
                                                    } else {
                                                        onSetCapability(
                                                            classItem.id,
                                                            option.key,
                                                            event.target.value === 'enabled',
                                                        )
                                                    }
                                                }}
                                            >
                                                <option value="inherit">
                                                    Heredar colegio ({setting.school_value ? 'Habilitada' : 'Deshabilitada'})
                                                </option>
                                                <option value="enabled">Habilitada</option>
                                                <option value="disabled">Deshabilitada</option>
                                            </select>
                                            {!isInherited && (
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="sm"
                                                    className="h-8 px-2 text-xs"
                                                    onClick={() => onResetCapability(classItem.id, option.key)}
                                                    disabled={isSaving}
                                                >
                                                    Restablecer
                                                </Button>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            )
                        })}
                    </div>

                    <div className="flex justify-end border-t border-gray-100 pt-3">
                        <Button type="button" variant="secondary" onClick={onClose} disabled={isSaving}>
                            Cerrar
                        </Button>
                    </div>
                </div>
            )}
        </Modal>
    )
}
