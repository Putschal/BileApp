// @ts-nocheck
"use client"

import { GripVertical } from "lucide-react"
import { Group as PanelGroup, Panel, Separator as PanelResizeHandle } from "react-resizable-panels"

import { cn } from "@/lib/utils"

const ResizablePanelGroup = ({
  className,
  direction,
  ...props
}: React.ComponentProps<typeof PanelGroup> & { direction?: "horizontal" | "vertical" }) => (
  <PanelGroup
    orientation={direction || "horizontal"}
    className={cn(
      "flex h-full w-full data-[panel-group-direction=vertical]:flex-col",
      className
    )}
    {...props}
  />
)

const ResizablePanel = Panel

const ResizableHandle = ({
  withHandle,
  className,
  ...props
}: React.ComponentProps<typeof PanelResizeHandle> & {
  withHandle?: boolean
}) => (
  <PanelResizeHandle
    className={cn(
      "relative flex w-2 items-center justify-center bg-transparent group outline-none",
      "data-[panel-group-direction=vertical]:h-2 data-[panel-group-direction=vertical]:w-full",
      className
    )}
    {...props}
  >
    {/* Visible Resizer Line */}
    <div className="absolute inset-y-0 w-[1px] bg-border group-hover:bg-blue-500 group-hover:w-[3px] group-hover:shadow-[0_0_8px_rgba(59,130,246,0.6)] transition-all duration-200 z-10 
      data-[panel-group-direction=vertical]:inset-x-0 data-[panel-group-direction=vertical]:h-[1px] data-[panel-group-direction=vertical]:w-full" />

    {withHandle && (
      <div className="z-20 flex h-6 w-4 items-center justify-center rounded-sm border bg-background shadow-sm transition-all group-hover:border-blue-500 group-active:bg-blue-500 group-active:text-white">
        <GripVertical className="h-3 w-3" />
      </div>
    )}
  </PanelResizeHandle>
)

export { ResizablePanelGroup, ResizablePanel, ResizableHandle }
