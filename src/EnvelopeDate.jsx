// Outlines from public/fonts/ChakraPetch-Medium.woff2, copyright 2018 The
// Chakra Petch Project Authors. SIL OFL 1.1, see public/fonts/OFL-ChakraPetch.txt.
// Each figure fits a 500 × 700 box centred at (0, 0). The 1 has its own
// integrated foot, so neither font metrics nor SVG text shaping can shift it.
const figures = [
  'M-250 245V-245L-146 -350H146L250 -245V245L146 350H-146ZM103 266 155 213V-213L103 -266H-103L-155 -213V213L-103 266Z',
  'M-48 -250 -203 -170V-258L-35 -350H48V266H250V350H-250V266H-48Z',
  'M-246 210 143 -141V-222L96 -266H-100L-147 -222V-163H-250V-253L-146 -350H142L246 -253V-113L-141 234V267H250V350H-246Z',
  'M-250 253V164H-150V222L-105 266H105L150 222V83L106 40H-102V-44H106L150 -87V-222L105 -266H-99L-144 -222V-164H-244V-253L-143 -350H149L250 -253V-59L190 -2L250 56V253L149 350H-149Z',
  'M77 211H-250V87L40 -350H169V127H250V211H169V350H77ZM79 130V-257H74L-160 99V130Z',
  'M-250 253V163H-150V222L-104 266H104L150 222V36L104 -7H-240V-350H235V-267H-142V-91H148L250 7V253L149 350H-149Z',
  'M-250 253V-253L-150 -350H146L246 -253V-167H147V-222L101 -266H-105L-151 -222V-9L-75 -82H150L250 15V253L150 350H-150ZM105 266 151 222V46L105 2H-57L-151 94V222L-105 266Z',
  'M143 -238V-266H-250V-350H250V-233L-53 350H-164Z',
  'M-250 253V52L-187 -11L-240 -64V-253L-143 -350H143L240 -253V-64L187 -11L250 52V253L153 350H-153ZM100 -47 144 -91V-222L100 -266H-100L-144 -222V-91L-100 -47ZM110 266 154 222V80L110 35H-110L-154 80V222L-110 266Z',
  'M-240 253V171H-141V222L-95 266H105L151 222V20L83 86H-150L-250 -11V-253L-150 -350H150L250 -253V253L150 350H-140ZM67 2 151 -80V-222L105 -266H-105L-151 -222V-42L-105 2Z',
]

export default function EnvelopeDate({ date, color }) {
  const rows = [date.day, date.month, date.year.slice(-2)]
  // Centre the three rows inside the gold frame, between y=37.82 and 99.79.
  const unit = 17.29 / 1000
  return (
    <g className="date-rows" transform="translate(69.03 68.81)" role="img" aria-label={date.short}
      fill={color} stroke={color} strokeWidth={10}>
      {rows.map((row, i) => (
        <g key={i} transform={`translate(0 ${(i - 1) * 15.652}) scale(${unit * .68} ${unit})`}>
          <path transform="translate(-325 0)" d={figures[row[0]]} />
          <path transform="translate(325 0)" d={figures[row[1]]} />
        </g>
      ))}
    </g>
  )
}
