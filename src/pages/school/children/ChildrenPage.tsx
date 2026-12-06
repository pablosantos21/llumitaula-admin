import { useCallback, useEffect, useState } from 'react'
import { useOutletContext, useParams } from 'react-router-dom'
import { useAuth } from '../../../contexts/AuthContext'
import type { DashboardOutletContext } from '../../../layouts/DashboardLayout'
import { ChildService, type Child } from '../../../services/children.service'
import { ClassService, type Class } from '../../../services/classes.service'
import { AllergenService, type Allergen } from '../../../services/allergens.service'
import { FamilyAccessService } from '../../../services/family-access.service'
import { summarizeChildFamilyAccess, type ChildFamilySummary } from '../../../lib/family-codes'
import { DataTable } from '../../../components/ui/data-table'
import { Button } from '../../../components/ui/button'
import { Input } from '../../../components/ui/input'
import { Plus, Search, Edit2, Loader2, Trash2, Upload, KeyRound } from 'lucide-react'
import { EditChildModal } from './components/EditChildModal'
import { AddChildModal } from './components/AddChildModal'
import { DeleteChildModal } from './components/DeleteChildModal'
import { ChildImportModal } from './components/ChildImportModal'
import { SchoolRegistrationCodeCard } from './components/SchoolRegistrationCodeCard'
import { ChildFamilyAccessModal } from './components/ChildFamilyAccessModal'
import { summarizeLunchWeekdays } from './lunch-days'

export default function ChildrenPage() {
    const { schoolId } = useParams<{ schoolId: string }>()
    const { isAdmin } = useAuth()
    const outletContext = useOutletContext<DashboardOutletContext | null>()
    const canImport = isAdmin && !!schoolId
    const [children, setChildren] = useState<Child[]>([])
    const [searchTerm, setSearchTerm] = useState('')
    const [isLoading, setIsLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [loadError, setLoadError] = useState<string | null>(null)
    const [editingChild, setEditingChild] = useState<Child | null>(null)
    const [familyChild, setFamilyChild] = useState<Child | null>(null)
    const [childToDelete, setChildToDelete] = useState<Child | null>(null)
    const [isAddModalOpen, setIsAddModalOpen] = useState(false)
    const [isImportModalOpen, setIsImportModalOpen] = useState(false)
    const [importSuccess, setImportSuccess] = useState<string | null>(null)
    const [classes, setClasses] = useState<Class[]>([])
    const [allergens, setAllergens] = useState<Allergen[]>([])
    const [familySummaryByChild, setFamilySummaryByChild] = useState<Map<string, ChildFamilySummary>>(new Map())
    const [isSaving, setIsSaving] = useState(false)
    const [deleteError, setDeleteError] = useState<string | null>(null)

    const refreshFamilySummary = useCallback(async () => {
        if (!schoolId) return
        try {
            const summaries = await FamilyAccessService.getSchoolChildrenFamilySummary(schoolId)
            setFamilySummaryByChild(new Map(summaries.map(item => [item.child_id, item])))
        } catch (err) {
            console.error('Error refreshing family summary:', err)
        }
    }, [schoolId])

    const reloadSchoolData = useCallback(async () => {
        if (!schoolId) {
            setLoadError('No se pudo identificar el colegio')
            setIsLoading(false)
            return
        }
        try {
            setIsLoading(true)
            const [childrenData, classesData, allergensData, familySummaries] = await Promise.all([
                ChildService.getChildrenBySchool(schoolId),
                ClassService.getClassesBySchool(schoolId),
                AllergenService.getAll(),
                FamilyAccessService.getSchoolChildrenFamilySummary(schoolId),
            ])
            setChildren(childrenData)
            setClasses(classesData)
            setAllergens(allergensData)
            setFamilySummaryByChild(new Map(familySummaries.map(item => [item.child_id, item])))
            setError(null)
            setLoadError(null)
        } catch (err) {
            console.error('Error fetching data:', err)
            setLoadError('No se pudieron cargar los datos')
        } finally {
            setIsLoading(false)
        }
    }, [schoolId])

    useEffect(() => {
        void reloadSchoolData()
    }, [reloadSchoolData])

    const filteredChildren = children.filter(child => {
        if (!child.is_active) return false
        const fullName = `${child.first_name} ${child.last_name}`.toLowerCase()
        const className = child.classes?.name.toLowerCase() || ''
        const search = searchTerm.toLowerCase()
        return fullName.includes(search) || className.includes(search)
    })

    const activeClasses = Array.from(new Map(
        classes
            .filter(cls => cls.is_active)
            .map(cls => [cls.id, cls] as const)
    ).values())
    const editClasses = editingChild
        ? Array.from(new Map([
            ...activeClasses,
            ...classes.filter(cls => cls.id === editingChild.class_id && !cls.is_active)
        ].map(cls => [cls.id, cls])).values())
        : activeClasses

    const handleImportSuccess = useCallback(async (summary: { insertados: number; omitidos: number; conError: number }) => {
        await reloadSchoolData()
        const parts = [`${summary.insertados} ${summary.insertados === 1 ? 'alumno añadido' : 'alumnos añadidos'}`]
        if (summary.omitidos > 0) parts.push(`${summary.omitidos} omitidos (duplicados)`)
        if (summary.conError > 0) parts.push(`${summary.conError} con error`)
        setImportSuccess(`Importación completada: ${parts.join(', ')}.`)
    }, [reloadSchoolData])

    const handleCreateChild = async (newChildData: { first_name: string; last_name: string; class_id: string; allergenIds: string[]; lunch_weekdays: number[] | null }): Promise<boolean> => {
        try {
            setIsSaving(true)
            setError(null)
            const { allergenIds, lunch_weekdays, ...childData } = newChildData
            const created = await ChildService.createChild(childData)
            if (allergenIds.length > 0) {
                await ChildService.setChildAllergens(created.id, allergenIds)
            }
            if (schoolId) {
                if (lunch_weekdays !== null) {
                    await ChildService.saveChildLunchDays(created.id, schoolId, lunch_weekdays)
                }
                const updatedChildren = await ChildService.getChildrenBySchool(schoolId)
                setChildren(updatedChildren)
            }
            return true
        } catch (err) {
            console.error('Error creating child:', err)
            setError('No se pudo inscribir al niño')
            return false
        } finally {
            setIsSaving(false)
        }
    }

    const handleUpdateChild = async (updatedChild: Child, allergenIds: string[], lunch_weekdays: number[] | null): Promise<boolean> => {
        try {
            setIsSaving(true)
            setError(null)
            const { id, first_name, last_name, class_id } = updatedChild
            const updates = { first_name, last_name, class_id }
            await ChildService.updateChild(id, updates)
            await ChildService.setChildAllergens(id, allergenIds)
            if (schoolId) {
                await ChildService.saveChildLunchDays(id, schoolId, lunch_weekdays)
                const updatedChildren = await ChildService.getChildrenBySchool(schoolId)
                setChildren(updatedChildren)
            }
            return true
        } catch (err) {
            console.error('Error updating child:', err)
            setError('No se pudo guardar el niño')
            return false
        } finally {
            setIsSaving(false)
        }
    }

    const handleDeleteChild = async (childId: string) => {
        try {
            setIsSaving(true)
            setError(null)
            await ChildService.setChildActive(childId, false)
            setChildren(prev => prev.filter(current => current.id !== childId))
            setChildToDelete(null)
        } catch (err) {
            console.error('Error deleting child:', err)
            setDeleteError('No se pudo eliminar al niño')
        } finally {
            setIsSaving(false)
        }
    }

    const columns = [
        {
            header: 'Nombre',
            accessor: (child: Child) => (
                <div className="flex items-center gap-3">
                    <div className="h-8 w-8 rounded-full bg-primary-50 flex items-center justify-center text-primary-700 font-bold text-xs">
                        {child.first_name[0]}{child.last_name[0]}
                    </div>
                    <span className="font-semibold text-gray-900">{child.first_name} {child.last_name}</span>
                </div>
            )
        },
        {
            header: 'Clase',
            accessor: (child: Child) => (
                <span className="text-sm font-medium text-gray-700">{child.classes?.name || 'Sin asignar'}</span>
            )
        },
        {
            header: 'Menú Especial',
            accessor: (child: Child) => {
                const hasAllergens = child.child_allergens && child.child_allergens.length > 0
                return (
                    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium ${hasAllergens ? 'bg-amber-100 text-amber-800' : 'bg-gray-100 text-gray-500'}`}>
                        {hasAllergens ? `Sí (${child.child_allergens!.length})` : 'No'}
                    </span>
                )
            }
        },
        {
            header: 'Comedor habitual',
            accessor: (child: Child) => {
                const { label, className } = summarizeLunchWeekdays(child.lunch_weekdays)
                return (
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${className}`}>
                        {label}
                    </span>
                )
            }
        },
        {
            header: 'Familias',
            accessor: (child: Child) => {
                const summary = familySummaryByChild.get(child.id)
                const hasLinked = (summary?.linked_parents_count ?? 0) > 0
                const hasPending = (summary?.pending_invitations_count ?? 0) > 0
                const tone = hasLinked
                    ? 'bg-green-100 text-green-800'
                    : hasPending
                        ? 'bg-blue-100 text-blue-800'
                        : 'bg-gray-100 text-gray-500'
                return (
                    <button
                        type="button"
                        onClick={() => setFamilyChild(child)}
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium transition-opacity hover:opacity-80 ${tone}`}
                        title="Gestionar códigos y familias vinculadas"
                    >
                        {summarizeChildFamilyAccess(summary)}
                    </button>
                )
            }
        },
        {
            header: 'Acciones',
            className: 'text-right',
            accessor: (child: Child) => (
                <div className="flex justify-end gap-2">
                    <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-gray-500 hover:text-primary-600"
                        title="Acceso familias"
                        aria-label={`Acceso familias de ${child.first_name} ${child.last_name}`}
                        onClick={() => setFamilyChild(child)}
                        disabled={isSaving}
                    >
                        <KeyRound className="h-4 w-4" />
                    </Button>
                    <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-gray-500 hover:text-primary-600"
                        title="Editar"
                        onClick={() => setEditingChild(child)}
                        disabled={isSaving}
                    >
                        <Edit2 className="h-4 w-4" />
                    </Button>
                    <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-red-500 hover:text-red-600 hover:bg-red-50"
                        title="Eliminar"
                        aria-label="Eliminar"
                        onClick={() => { setChildToDelete(child); setDeleteError(null) }}
                        disabled={isSaving}
                    >
                        <Trash2 className="h-4 w-4" />
                    </Button>
                </div>
            )
        }
    ]

    if (isLoading) {
        return (
            <div className="flex flex-col items-center justify-center p-12">
                <Loader2 className="h-8 w-8 text-primary-600 animate-spin mb-4" />
                <p className="text-gray-500">Cargando alumnos...</p>
            </div>
        )
    }

    if (loadError) {
        return (
            <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-lg text-center">
                {loadError}
            </div>
        )
    }

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900">Listado de Niños</h1>
                    <p className="text-sm text-gray-500">Consulta y gestiona la información de los alumnos comensales.</p>
                </div>
                {error && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</div>}
                {importSuccess && (
                    <div className="flex items-start justify-between gap-3 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800" role="status">
                        <span>{importSuccess} La lista de alumnos ya se ha recargado.</span>
                        <button
                            type="button"
                            onClick={() => setImportSuccess(null)}
                            className="flex-shrink-0 rounded px-2 py-0.5 text-green-700 hover:bg-green-100"
                            aria-label="Descartar aviso de importación"
                        >
                            ✕
                        </button>
                    </div>
                )}
                <div className="flex gap-2">
                    {canImport && (
                        <Button
                            variant="secondary"
                            className="flex items-center gap-2"
                            onClick={() => { setImportSuccess(null); setIsImportModalOpen(true) }}
                        >
                            <Upload className="h-4 w-4" />
                            Importar Excel
                        </Button>
                    )}
                    <Button
                        className="flex items-center gap-2"
                        onClick={() => setIsAddModalOpen(true)}
                    >
                        <Plus className="h-4 w-4" />
                        Inscribir Niño
                    </Button>
                </div>
            </div>

            {schoolId && (
                <SchoolRegistrationCodeCard
                    schoolId={schoolId}
                    schoolName={outletContext?.school?.name}
                />
            )}

            <div className="flex flex-col md:flex-row gap-4">
                <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <Input
                        placeholder="Buscar por nombre o clase..."
                        className="pl-10"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                </div>
            </div>

            <DataTable
                columns={columns}
                data={filteredChildren}
            />

            <EditChildModal
                isOpen={!!editingChild}
                onClose={() => setEditingChild(null)}
                child={editingChild}
                classes={editClasses}
                allergens={allergens}
                isLoading={isSaving}
                onSave={handleUpdateChild}
            />

            <AddChildModal
                isOpen={isAddModalOpen}
                onClose={() => setIsAddModalOpen(false)}
                classes={activeClasses}
                allergens={allergens}
                isLoading={isSaving}
                onSave={handleCreateChild}
            />

            <DeleteChildModal
                isOpen={!!childToDelete}
                onClose={() => { if (!isSaving) { setChildToDelete(null); setDeleteError(null) } }}
                child={childToDelete}
                isLoading={isSaving}
                error={deleteError}
                onConfirm={handleDeleteChild}
            />

            {canImport && (
                <ChildImportModal
                    isOpen={isImportModalOpen}
                    onClose={() => setIsImportModalOpen(false)}
                    classes={activeClasses}
                    existingChildren={children}
                    onImported={handleImportSuccess}
                />
            )}

            <ChildFamilyAccessModal
                isOpen={!!familyChild}
                onClose={() => setFamilyChild(null)}
                child={familyChild}
                onChanged={() => void refreshFamilySummary()}
            />

        </div>
    )
}
