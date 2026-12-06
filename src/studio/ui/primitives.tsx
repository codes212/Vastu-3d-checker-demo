import type {
    ButtonHTMLAttributes,
    KeyboardEvent as ReactKeyboardEvent,
    ReactElement,
    ReactNode
} from 'react'
import type { LengthUnit } from '@/studio/model/types'

import {
    cloneElement,
    forwardRef,
    useCallback,
    useEffect,
    useId,
    useLayoutEffect,
    useRef,
    useState
} from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatLength, parseLength } from '@/studio/model/units'

export const Kbd = ({ children, className }: { children: ReactNode, className?: string }): ReactNode => (
    <kbd className={cn('inline-flex h-[18px] min-w-[18px] items-center justify-center rounded border border-white/15 bg-white/5 px-1 font-mono text-[10px] font-medium text-[#cfc6b6]', className)}>
        {children}
    </kbd>
)

interface TooltipProps {
    content: ReactNode
    shortcut?: string
    side?: 'top' | 'bottom' | 'left' | 'right'
    children: ReactElement<{ onMouseEnter?: (event: unknown) => void, onMouseLeave?: (event: unknown) => void, onFocus?: (event: unknown) => void, onBlur?: (event: unknown) => void, 'aria-describedby'?: string }>
    delay?: number
}

export const Tooltip = ({ content, shortcut, side = 'bottom', children, delay = 380 }: TooltipProps): ReactNode => {
    const [open, setOpen] = useState(false)
    const [position, setPosition] = useState<{ x: number, y: number } | null>(null)
    const timer = useRef<number | null>(null)
    const anchor = useRef<HTMLElement | null>(null)
    const id = useId()

    const show = (target: HTMLElement) => {
        anchor.current = target
        if (timer.current) window.clearTimeout(timer.current)
        timer.current = window.setTimeout(() => {
            const rect = target.getBoundingClientRect()
            const x = side === 'left' ? rect.left - 8 : side === 'right' ? rect.right + 8 : rect.left + rect.width / 2
            const y = side === 'top' ? rect.top - 8 : side === 'bottom' ? rect.bottom + 8 : rect.top + rect.height / 2
            setPosition({ x, y })
            setOpen(true)
        }, delay)
    }

    const hide = () => {
        if (timer.current) window.clearTimeout(timer.current)
        setOpen(false)
    }

    useEffect(() => () => {
        if (timer.current) window.clearTimeout(timer.current)
    }, [])

    const transform = side === 'left' ? 'translate(-100%, -50%)' : side === 'right' ? 'translate(0, -50%)' : side === 'top' ? 'translate(-50%, -100%)' : 'translate(-50%, 0)'

    return (
        <>
            {cloneElement(children, {
                onMouseEnter: (event: unknown) => {
                    children.props.onMouseEnter?.(event)
                    show((event as { currentTarget: HTMLElement }).currentTarget)
                },
                onMouseLeave: (event: unknown) => {
                    children.props.onMouseLeave?.(event)
                    hide()
                },
                onFocus: (event: unknown) => {
                    children.props.onFocus?.(event)
                    show((event as { currentTarget: HTMLElement }).currentTarget)
                },
                onBlur: (event: unknown) => {
                    children.props.onBlur?.(event)
                    hide()
                },
                'aria-describedby': open ? id : undefined
            })}
            {open && position && typeof document !== 'undefined' && createPortal(
                <div
                    id={id}
                    role='tooltip'
                    className='pointer-events-none fixed z-[100] max-w-[260px] rounded-md bg-[#0f0e0d] px-2 py-1 text-[11px] leading-snug text-[#efe6d4] shadow-lg ring-1 ring-white/10 animate-in fade-in duration-100'
                    style={{ left: position.x, top: position.y, transform }}
                >
                    <span>{content}</span>
                    {shortcut && <Kbd className='ml-1.5 align-middle'>{shortcut}</Kbd>}
                </div>,
                document.body
            )}
        </>
    )
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    label: string
    shortcut?: string
    active?: boolean
    tooltipSide?: 'top' | 'bottom' | 'left' | 'right'
    size?: 'sm' | 'md' | 'lg'
    tone?: 'dark' | 'light'
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(({ label, shortcut, active, tooltipSide = 'bottom', size = 'md', tone = 'dark', className, children, ...rest }, ref) => (
    <Tooltip content={label} shortcut={shortcut} side={tooltipSide}>
        <button
            ref={ref}
            type='button'
            aria-label={label}
            aria-pressed={active === undefined ? undefined : active}
            className={cn(
                'inline-flex shrink-0 items-center justify-center rounded-md transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#e0a043] disabled:pointer-events-none disabled:opacity-35',
                size === 'sm' && 'size-7',
                size === 'md' && 'size-8',
                size === 'lg' && 'size-10',
                tone === 'dark' && (active ? 'bg-[#e0a043]/20 text-[#f3c47a] ring-1 ring-[#e0a043]/40' : 'text-[#cfc6b6] hover:bg-white/8 hover:text-white'),
                tone === 'light' && (active ? 'bg-[#1c1b19] text-white' : 'text-[#4a4239] hover:bg-black/5'),
                className
            )}
            {...rest}
        >
            {children}
        </button>
    </Tooltip>
))

IconButton.displayName = 'IconButton'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline'
    size?: 'xs' | 'sm' | 'md'
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(({ variant = 'secondary', size = 'sm', className, type = 'button', ...rest }, ref) => (
    <button
        ref={ref}
        type={type}
        className={cn(
            'inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#e0a043] disabled:pointer-events-none disabled:opacity-40',
            size === 'xs' && 'h-6 px-2 text-[11px]',
            size === 'sm' && 'h-7 px-2.5 text-[12px]',
            size === 'md' && 'h-9 px-3.5 text-[13px]',
            variant === 'primary' && 'bg-primary text-primary-foreground hover:bg-primary/90',
            variant === 'secondary' && 'bg-white/8 text-[#ece4d4] ring-1 ring-white/10 hover:bg-white/12',
            variant === 'outline' && 'text-[#ece4d4] ring-1 ring-white/15 hover:bg-white/6',
            variant === 'ghost' && 'text-[#cfc6b6] hover:bg-white/8 hover:text-white',
            variant === 'danger' && 'bg-[#b5473b]/90 text-white hover:bg-[#b5473b]',
            className
        )}
        {...rest}
    />
))

Button.displayName = 'Button'

export const Field = ({ label, hint, children, className, htmlFor }: { label: ReactNode, hint?: ReactNode, children: ReactNode, className?: string, htmlFor?: string }): ReactNode => (
    <div className={cn('flex flex-col gap-1', className)}>
        <label htmlFor={htmlFor} className='text-[10.5px] font-medium uppercase tracking-[0.06em] text-[#9d968a]'>{label}</label>
        {children}
        {hint && <p className='text-[11px] leading-snug text-[#8d867a]'>{hint}</p>}
    </div>
)

export const inputClass = 'h-7 w-full min-w-0 rounded-md border border-white/10 bg-black/25 px-2 text-[12px] text-[#efe6d4] placeholder:text-[#77706a] outline-none transition-colors focus:border-[#e0a043]/70 focus:bg-black/35 disabled:opacity-50'

interface CommitInputProps {
    value: string
    onCommit: (value: string) => void
    className?: string
    placeholder?: string
    id?: string
    disabled?: boolean
    ariaLabel?: string
    inputRef?: (element: HTMLInputElement | null) => void
}

/** Text input that only reports its value on Enter or blur, so typing never floods history. */
export const CommitInput = ({ value, onCommit, className, placeholder, id, disabled, ariaLabel, inputRef }: CommitInputProps): ReactNode => {
    const [draft, setDraft] = useState(value)
    const focused = useRef(false)

    useEffect(() => {
        if (!focused.current) setDraft(value)
    }, [value])

    const commit = () => {
        if (draft !== value) onCommit(draft)
    }

    return (
        <input
            ref={inputRef}
            id={id}
            aria-label={ariaLabel}
            disabled={disabled}
            className={cn(inputClass, className)}
            value={draft}
            placeholder={placeholder}
            onFocus={() => {
                focused.current = true
            }}
            onChange={event => setDraft(event.target.value)}
            onBlur={() => {
                focused.current = false
                commit()
            }}
            onKeyDown={(event: ReactKeyboardEvent<HTMLInputElement>) => {
                if (event.key === 'Enter') {
                    commit()
                    event.currentTarget.blur()
                }
                if (event.key === 'Escape') {
                    setDraft(value)
                    event.currentTarget.blur()
                }
            }}
        />
    )
}

interface LengthInputProps {
    value: number
    units: LengthUnit
    onCommit: (mm: number) => void
    min?: number
    max?: number
    id?: string
    disabled?: boolean
    ariaLabel?: string
    className?: string
}

export const LengthInput = ({ value, units, onCommit, min = 0, max = 1e7, id, disabled, ariaLabel, className }: LengthInputProps): ReactNode => {
    const formatted = formatLength(value, units, { precise: units === 'ft-in' })
    const [invalid, setInvalid] = useState(false)

    return (
        <div className='relative'>
            <CommitInput
                id={id}
                ariaLabel={ariaLabel}
                disabled={disabled}
                value={formatted}
                className={cn('font-mono', invalid && 'border-[#d9574a]', className)}
                onCommit={text => {
                    const parsed = parseLength(text, units)
                    if (parsed === null || parsed < min || parsed > max) {
                        setInvalid(true)
                        window.setTimeout(() => setInvalid(false), 1400)
                        return
                    }
                    setInvalid(false)
                    onCommit(Math.round(parsed))
                }}
            />
        </div>
    )
}

interface NumberInputProps {
    value: number
    onCommit: (value: number) => void
    min?: number
    max?: number
    step?: number
    suffix?: string
    id?: string
    ariaLabel?: string
    decimals?: number
    className?: string
}

export const NumberInput = ({ value, onCommit, min = -Infinity, max = Infinity, suffix, id, ariaLabel, decimals = 1, className }: NumberInputProps): ReactNode => {
    const text = Number.isFinite(value) ? `${Number(value.toFixed(decimals))}` : ''

    return (
        <div className={cn('relative', className)}>
            <CommitInput
                id={id}
                ariaLabel={ariaLabel}
                value={text}
                className={cn('font-mono', suffix && 'pr-7')}
                onCommit={raw => {
                    const parsed = Number(raw.replace(/[^0-9.+-]/g, ''))
                    if (!Number.isFinite(parsed)) return
                    onCommit(Math.min(max, Math.max(min, parsed)))
                }}
            />
            {suffix && <span className='pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-[#8d867a]'>{suffix}</span>}
        </div>
    )
}

interface SelectProps<T extends string> {
    value: T
    onChange: (value: T) => void
    options: Array<{ value: T, label: string, group?: string }>
    id?: string
    ariaLabel?: string
    className?: string
    disabled?: boolean
}

export const Select = <T extends string>({ value, onChange, options, id, ariaLabel, className, disabled }: SelectProps<T>): ReactNode => {
    const groups = Array.from(new Set(options.map(option => option.group).filter(Boolean))) as string[]

    return (
        <div className={cn('relative', className)}>
            <select
                id={id}
                aria-label={ariaLabel}
                disabled={disabled}
                value={value}
                onChange={event => onChange(event.target.value as T)}
                className={cn(inputClass, 'appearance-none pr-7')}
            >
                {groups.length
                    ? groups.map(group => (
                        <optgroup key={group} label={group}>
                            {options.filter(option => option.group === group).map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                        </optgroup>
                    ))
                    : options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
            <ChevronDown className='pointer-events-none absolute right-2 top-1/2 size-3.5 -translate-y-1/2 text-[#8d867a]' />
        </div>
    )
}

export const Switch = ({ checked, onChange, label, id, disabled }: { checked: boolean, onChange: (checked: boolean) => void, label: string, id?: string, disabled?: boolean }): ReactNode => (
    <button
        id={id}
        type='button'
        role='switch'
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
            'relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-full transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#e0a043] disabled:opacity-40',
            checked ? 'bg-[#e0a043]' : 'bg-white/15'
        )}
    >
        <span className={cn('inline-block size-3.5 rounded-full bg-white shadow transition-transform', checked ? 'translate-x-[15px]' : 'translate-x-[2px]')} />
    </button>
)

export const ToggleRow = ({ label, checked, onChange, hint }: { label: ReactNode, checked: boolean, onChange: (checked: boolean) => void, hint?: ReactNode }): ReactNode => {
    const id = useId()

    return (
        <div className='flex items-start justify-between gap-3 py-1'>
            <label htmlFor={id} className='flex min-w-0 flex-col text-[12px] text-[#e3dacb]'>
                <span>{label}</span>
                {hint && <span className='text-[11px] text-[#8d867a]'>{hint}</span>}
            </label>
            <Switch id={id} checked={checked} onChange={onChange} label={typeof label === 'string' ? label : 'Toggle'} />
        </div>
    )
}

export const Slider = ({ value, min, max, step = 1, onChange, onCommit, label, id, className }: { value: number, min: number, max: number, step?: number, onChange: (value: number) => void, onCommit?: (value: number) => void, label: string, id?: string, className?: string }): ReactNode => (
    <input
        id={id}
        type='range'
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={event => onChange(Number(event.target.value))}
        onPointerUp={event => onCommit?.(Number((event.target as HTMLInputElement).value))}
        onKeyUp={event => onCommit?.(Number((event.target as HTMLInputElement).value))}
        className={cn('studio-range w-full', className)}
    />
)

interface SegmentedProps<T extends string> {
    value: T
    onChange: (value: T) => void
    options: Array<{ value: T, label: ReactNode, title?: string }>
    className?: string
    size?: 'xs' | 'sm'
    ariaLabel: string
}

export const Segmented = <T extends string>({ value, onChange, options, className, size = 'sm', ariaLabel }: SegmentedProps<T>): ReactNode => (
    <div role='radiogroup' aria-label={ariaLabel} className={cn('inline-flex rounded-md bg-black/30 p-0.5 ring-1 ring-white/10', className)}>
        {options.map(option => (
            <button
                key={option.value}
                type='button'
                role='radio'
                aria-checked={option.value === value}
                title={option.title}
                onClick={() => onChange(option.value)}
                className={cn(
                    'inline-flex flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-[5px] font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#e0a043]',
                    size === 'xs' ? 'h-6 px-2 text-[11px]' : 'h-7 px-2.5 text-[12px]',
                    option.value === value ? 'bg-[#efe6d4] text-[#1c1b19] shadow-sm' : 'text-[#bdb4a5] hover:text-white'
                )}
            >
                {option.label}
            </button>
        ))}
    </div>
)

export const ColorField = ({ value, onChange, swatches = [], label }: { value: string, onChange: (color: string) => void, swatches?: string[], label: string }): ReactNode => {
    const id = useId()

    return (
        <div className='flex flex-col gap-1.5'>
            <div className='flex items-center gap-2'>
                <label htmlFor={id} className='relative size-7 shrink-0 cursor-pointer overflow-hidden rounded-md ring-1 ring-white/20' style={{ background: value }}>
                    <span className='sr-only'>{label}</span>
                    <input id={id} type='color' value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#ffffff'} onChange={event => onChange(event.target.value)} className='absolute inset-0 size-full cursor-pointer opacity-0' />
                </label>
                <CommitInput
                    ariaLabel={`${label} hex value`}
                    value={value}
                    className='font-mono uppercase'
                    onCommit={raw => {
                        const hex = raw.trim().startsWith('#') ? raw.trim() : `#${raw.trim()}`
                        if (/^#[0-9a-f]{6}$/i.test(hex)) onChange(hex.toLowerCase())
                    }}
                />
            </div>
            {swatches.length > 0 && (
                <div className='flex flex-wrap gap-1'>
                    {swatches.map(color => (
                        <button
                            key={color}
                            type='button'
                            aria-label={`Use colour ${color}`}
                            onClick={() => onChange(color)}
                            className={cn('size-5 rounded ring-1 ring-white/15 transition-transform hover:scale-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#e0a043]', value.toLowerCase() === color.toLowerCase() && 'ring-2 ring-[#e0a043]')}
                            style={{ background: color }}
                        />
                    ))}
                </div>
            )}
        </div>
    )
}

export const Section = ({ title, children, actions, defaultOpen = true, className }: { title: ReactNode, children: ReactNode, actions?: ReactNode, defaultOpen?: boolean, className?: string }): ReactNode => {
    const [open, setOpen] = useState(defaultOpen)
    const id = useId()

    return (
        <section className={cn('border-b border-white/[0.06]', className)}>
            <div className='flex items-center gap-1 px-3 pt-2.5'>
                <button
                    type='button'
                    aria-expanded={open}
                    aria-controls={id}
                    onClick={() => setOpen(!open)}
                    className='flex flex-1 items-center gap-1.5 rounded py-0.5 text-left text-[11px] font-semibold uppercase tracking-[0.08em] text-[#a8a093] hover:text-[#e3dacb] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#e0a043]'
                >
                    <ChevronDown className={cn('size-3 transition-transform', !open && '-rotate-90')} />
                    {title}
                </button>
                {actions}
            </div>
            {open && <div id={id} className='px-3 pb-3 pt-2'>{children}</div>}
        </section>
    )
}

export const Badge = ({ children, tone = 'neutral', className }: { children: ReactNode, tone?: 'neutral' | 'major' | 'moderate' | 'minor' | 'success' | 'info' | 'accent', className?: string }): ReactNode => (
    <span
        className={cn(
            'inline-flex items-center gap-1 whitespace-nowrap rounded px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide',
            tone === 'neutral' && 'bg-white/8 text-[#cfc6b6]',
            tone === 'major' && 'bg-[#d9574a]/20 text-[#ff9d8f]',
            tone === 'moderate' && 'bg-[#e3b341]/18 text-[#f2cd6e]',
            tone === 'minor' && 'bg-[#6c9bd2]/18 text-[#9cc0ea]',
            tone === 'success' && 'bg-[#4caf7a]/20 text-[#8fdcb0]',
            tone === 'info' && 'bg-[#8e9bab]/20 text-[#c3cdd8]',
            tone === 'accent' && 'bg-[#e0a043]/20 text-[#f3c47a]',
            className
        )}
    >
        {children}
    </span>
)

interface DialogProps {
    open: boolean
    onClose: () => void
    title: ReactNode
    description?: ReactNode
    children: ReactNode
    footer?: ReactNode
    width?: 'sm' | 'md' | 'lg' | 'xl'
    dismissible?: boolean
}

export const Dialog = ({ open, onClose, title, description, children, footer, width = 'md', dismissible = true }: DialogProps): ReactNode => {
    const panelRef = useRef<HTMLDivElement>(null)
    const titleId = useId()
    const descriptionId = useId()
    const restoreFocus = useRef<HTMLElement | null>(null)

    useEffect(() => {
        if (!open) return

        restoreFocus.current = document.activeElement as HTMLElement | null
        const timer = window.setTimeout(() => {
            const focusable = panelRef.current?.querySelector<HTMLElement>('[data-autofocus], input, select, textarea, button:not([data-close])')
            focusable?.focus()
        }, 20)

        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape' && dismissible) {
                event.stopImmediatePropagation()
                onClose()
            }

            if (event.key === 'Tab' && panelRef.current) {
                const nodes = Array.from(panelRef.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'))
                if (!nodes.length) return
                const first = nodes[0]
                const last = nodes[nodes.length - 1]
                if (event.shiftKey && document.activeElement === first) {
                    event.preventDefault()
                    last.focus()
                }
                else if (!event.shiftKey && document.activeElement === last) {
                    event.preventDefault()
                    first.focus()
                }
            }
        }

        window.addEventListener('keydown', onKey, true)

        return () => {
            window.clearTimeout(timer)
            window.removeEventListener('keydown', onKey, true)
            restoreFocus.current?.focus?.()
        }
    }, [open, onClose, dismissible])

    if (!open || typeof document === 'undefined') return null

    return createPortal(
        <div className='fixed inset-0 z-[80] flex items-center justify-center p-4'>
            <div className='absolute inset-0 bg-black/55 backdrop-blur-[2px] animate-in fade-in duration-150' onClick={dismissible ? onClose : undefined} aria-hidden='true' />
            <div
                ref={panelRef}
                role='dialog'
                aria-modal='true'
                aria-labelledby={titleId}
                aria-describedby={description ? descriptionId : undefined}
                className={cn(
                    'relative flex max-h-[min(88dvh,860px)] w-full flex-col overflow-hidden rounded-xl border border-white/10 bg-[#211f1c] text-[#efe6d4] shadow-2xl animate-in fade-in zoom-in-95 duration-150',
                    width === 'sm' && 'max-w-sm',
                    width === 'md' && 'max-w-lg',
                    width === 'lg' && 'max-w-3xl',
                    width === 'xl' && 'max-w-5xl'
                )}
            >
                <div className='flex items-start justify-between gap-4 border-b border-white/[0.07] px-5 py-4'>
                    <div className='min-w-0'>
                        <h2 id={titleId} className='font-heading text-[19px] font-semibold leading-tight text-[#f5ecdb]'>{title}</h2>
                        {description && <p id={descriptionId} className='mt-1 text-[12.5px] leading-relaxed text-[#a8a093]'>{description}</p>}
                    </div>
                    {dismissible && (
                        <button type='button' data-close onClick={onClose} className='rounded-md p-1 text-[#a8a093] hover:bg-white/8 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#e0a043]' aria-label='Close dialog'>
                            <X className='size-4' />
                        </button>
                    )}
                </div>
                <div className='studio-scroll min-h-0 flex-1 overflow-y-auto px-5 py-4'>{children}</div>
                {footer && <div className='flex items-center justify-end gap-2 border-t border-white/[0.07] bg-black/15 px-5 py-3'>{footer}</div>}
            </div>
        </div>,
        document.body
    )
}

export interface MenuItem {
    label: string
    icon?: ReactNode
    shortcut?: string
    onSelect?: () => void
    disabled?: boolean
    danger?: boolean
    separator?: boolean
    hint?: string
}

interface MenuProps {
    trigger: (props: { onClick: () => void, 'aria-expanded': boolean, 'aria-haspopup': 'menu' }) => ReactNode
    items: MenuItem[]
    align?: 'start' | 'end'
    width?: number
}

export const Menu = ({ trigger, items, align = 'start', width = 220 }: MenuProps): ReactNode => {
    const [open, setOpen] = useState(false)
    const wrapper = useRef<HTMLDivElement>(null)
    const menuRef = useRef<HTMLDivElement>(null)
    const [position, setPosition] = useState<{ left: number, top: number } | null>(null)

    const close = useCallback(() => setOpen(false), [])

    useLayoutEffect(() => {
        if (!open || !wrapper.current) return
        const rect = wrapper.current.getBoundingClientRect()
        const left = align === 'end' ? Math.max(8, rect.right - width) : Math.min(window.innerWidth - width - 8, rect.left)
        setPosition({ left, top: rect.bottom + 4 })
    }, [open, align, width])

    useEffect(() => {
        if (!open) return

        const onPointer = (event: PointerEvent) => {
            const target = event.target as Node
            if (!wrapper.current?.contains(target) && !menuRef.current?.contains(target)) close()
        }

        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.stopImmediatePropagation()
                close()
            }

            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault()
                const buttons = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('button:not([disabled])') ?? [])
                if (!buttons.length) return
                const index = buttons.indexOf(document.activeElement as HTMLButtonElement)
                const next = event.key === 'ArrowDown' ? (index + 1) % buttons.length : (index - 1 + buttons.length) % buttons.length
                buttons[next].focus()
            }
        }

        window.addEventListener('pointerdown', onPointer, true)
        window.addEventListener('keydown', onKey, true)
        const timer = window.setTimeout(() => menuRef.current?.querySelector<HTMLButtonElement>('button:not([disabled])')?.focus(), 10)

        return () => {
            window.removeEventListener('pointerdown', onPointer, true)
            window.removeEventListener('keydown', onKey, true)
            window.clearTimeout(timer)
        }
    }, [open, close])

    return (
        <div ref={wrapper} className='relative inline-flex'>
            {trigger({ onClick: () => setOpen(!open), 'aria-expanded': open, 'aria-haspopup': 'menu' })}
            {open && position && typeof document !== 'undefined' && createPortal(
                <div
                    ref={menuRef}
                    role='menu'
                    className='fixed z-[90] overflow-hidden rounded-lg border border-white/10 bg-[#262421] py-1 text-[12px] text-[#e8dfcf] shadow-2xl animate-in fade-in zoom-in-95 duration-100'
                    style={{ left: position.left, top: position.top, width }}
                >
                    {items.map((item, index) => item.separator
                        ? <div key={`sep-${index}`} className='my-1 h-px bg-white/[0.07]' role='separator' />
                        : (
                            <button
                                key={item.label}
                                type='button'
                                role='menuitem'
                                disabled={item.disabled}
                                onClick={() => {
                                    close()
                                    item.onSelect?.()
                                }}
                                className={cn('flex w-full items-center gap-2.5 px-3 py-1.5 text-left hover:bg-white/8 focus-visible:bg-white/8 focus-visible:outline-none disabled:opacity-40', item.danger && 'text-[#ff9d8f]')}
                            >
                                <span className='flex size-4 items-center justify-center text-[#bdb4a5]'>{item.icon}</span>
                                <span className='flex min-w-0 flex-1 flex-col'>
                                    <span className='truncate'>{item.label}</span>
                                    {item.hint && <span className='truncate text-[10.5px] text-[#8d867a]'>{item.hint}</span>}
                                </span>
                                {item.shortcut && <Kbd>{item.shortcut}</Kbd>}
                            </button>
                        ))}
                </div>,
                document.body
            )}
        </div>
    )
}

interface PopoverProps {
    trigger: (props: { onClick: () => void, 'aria-expanded': boolean }) => ReactNode
    children: (close: () => void) => ReactNode
    align?: 'start' | 'end' | 'center'
    width?: number
    side?: 'bottom' | 'top'
}

export const Popover = ({ trigger, children, align = 'start', width = 280, side = 'bottom' }: PopoverProps): ReactNode => {
    const [open, setOpen] = useState(false)
    const wrapper = useRef<HTMLDivElement>(null)
    const panel = useRef<HTMLDivElement>(null)
    const [position, setPosition] = useState<{ left: number, top: number } | null>(null)

    useLayoutEffect(() => {
        if (!open || !wrapper.current) return
        const rect = wrapper.current.getBoundingClientRect()
        let left = align === 'end' ? rect.right - width : align === 'center' ? rect.left + rect.width / 2 - width / 2 : rect.left
        left = Math.max(8, Math.min(window.innerWidth - width - 8, left))
        const top = side === 'bottom' ? rect.bottom + 6 : rect.top - 6
        setPosition({ left, top })
    }, [open, align, width, side])

    useEffect(() => {
        if (!open) return

        const onPointer = (event: PointerEvent) => {
            const target = event.target as Node
            if (!wrapper.current?.contains(target) && !panel.current?.contains(target)) setOpen(false)
        }

        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.stopImmediatePropagation()
                setOpen(false)
            }
        }

        window.addEventListener('pointerdown', onPointer, true)
        window.addEventListener('keydown', onKey, true)

        return () => {
            window.removeEventListener('pointerdown', onPointer, true)
            window.removeEventListener('keydown', onKey, true)
        }
    }, [open])

    return (
        <div ref={wrapper} className='relative inline-flex'>
            {trigger({ onClick: () => setOpen(!open), 'aria-expanded': open })}
            {open && position && typeof document !== 'undefined' && createPortal(
                <div
                    ref={panel}
                    role='dialog'
                    className='fixed z-[85] rounded-lg border border-white/10 bg-[#262421] p-3 text-[12px] text-[#e8dfcf] shadow-2xl animate-in fade-in zoom-in-95 duration-100'
                    style={{ left: position.left, top: side === 'bottom' ? position.top : undefined, bottom: side === 'top' ? window.innerHeight - position.top : undefined, width }}
                >
                    {children(() => setOpen(false))}
                </div>,
                document.body
            )}
        </div>
    )
}

export const EmptyState = ({ icon, title, children }: { icon?: ReactNode, title: ReactNode, children?: ReactNode }): ReactNode => (
    <div className='flex flex-col items-center gap-2 px-4 py-8 text-center'>
        {icon && <div className='text-[#8d867a]'>{icon}</div>}
        <p className='text-[12.5px] font-medium text-[#d8cfbf]'>{title}</p>
        {children && <div className='text-[11.5px] leading-relaxed text-[#8d867a]'>{children}</div>}
    </div>
)
