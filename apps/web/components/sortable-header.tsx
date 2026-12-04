import { TableHead } from '@/components/ui/table'
import { ChevronDown, ChevronUp } from '@/lib/icons'
import type { SortDir } from '@/lib/admin-api'

interface SortableHeaderProps<Field extends string> {
  field: Field
  sortBy: Field
  sortDir: SortDir
  onSort: (field: Field) => void
  children: React.ReactNode
  className?: string
}

export function SortableHeader<Field extends string>({
  field,
  sortBy,
  sortDir,
  onSort,
  children,
  className,
}: SortableHeaderProps<Field>) {
  const active = sortBy === field
  return (
    <TableHead className={className}>
      <button
        onClick={() => onSort(field)}
        className="inline-flex items-center gap-1 hover:text-foreground"
      >
        {children}
        {active ? (
          sortDir === 'asc' ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )
        ) : (
          <ChevronDown className="h-3.5 w-3.5 opacity-0 group-hover:opacity-30" />
        )}
      </button>
    </TableHead>
  )
}
