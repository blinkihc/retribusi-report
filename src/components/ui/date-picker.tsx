import { format } from 'date-fns'
import { id } from 'date-fns/locale'
import { Calendar as CalendarIcon } from 'lucide-react'
import { businessNow } from '../../lib/business-time'

import { cn } from '../../lib/utils/cn'
import { Calendar } from './calendar'
import { Popover, PopoverContent, PopoverTrigger } from './popover'

interface DatePickerProps {
  date?: Date
  setDate: (date?: Date) => void
  placeholder?: string
  disabled?: boolean
  className?: string
  invalid?: boolean
}

export function DatePicker({
  date,
  setDate,
  placeholder = 'Pilih tanggal',
  disabled = false,
  invalid = false,
  className,
}: DatePickerProps) {
  const today = businessNow()
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          id="tanggal"
          aria-invalid={invalid}
          disabled={disabled}
          className={cn('lw-date', className)}
        >
          <CalendarIcon />
          {date ? format(date, 'd MMMM yyyy', { locale: id }) : placeholder}
        </button>
      </PopoverTrigger>
      <PopoverContent
        className="srui lw-calendar w-auto p-0 border rounded-lg shadow-lg"
        align="start"
      >
        <Calendar
          today={today}
          defaultMonth={date ?? today}
          locale={id}
          mode="single"
          selected={date}
          onSelect={setDate}
          initialFocus
        />
      </PopoverContent>
    </Popover>
  )
}
