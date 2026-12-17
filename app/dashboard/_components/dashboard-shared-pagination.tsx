import { useRouter, useSearchParams } from "next/navigation"
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"
import { Button } from "@/components/ui/button"

export function Dashboard_shared_history_pagination({ page, pageCount }: { page: number, pageCount: number }) {

    const router = useRouter()
    const searchParams = useSearchParams()

    function onPageChange(nextPage: number) {
        const params = new URLSearchParams(searchParams.toString())
        params.set("page", String(nextPage))
        router.push(`?${params.toString()}`)
    }

    if (pageCount <= 1) return null

    return (
        <div className="mt-auto flex items-center justify-center gap-2">
            <Button variant="ghost" size="icon" disabled={page === 1} onClick={() => onPageChange(page - 1)} aria-label="Previous page">
                <ChevronLeftIcon />
            </Button>
            <span className="flex size-8 items-center justify-center rounded-lg bg-muted text-sm">{page}</span>
            <Button variant="ghost" size="icon" disabled={page === pageCount} onClick={() => onPageChange(page + 1)} aria-label="Next page">
                <ChevronRightIcon />
            </Button>
        </div>
    )
}
