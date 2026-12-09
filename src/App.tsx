import { useState } from 'react'

import Settings from "./features/settings/Settings"
import Medications from "./features/meds/Medications"
import Todos from "./features/todos/Todos"
import { useToday } from "./components/useToday"

const tabs = ['할 일', '약', '설정'] as const

export default function App() {
  const [tab, setTab] = useState<(typeof tabs)[number]>('할 일')
  const today = useToday()
  return <div className="shell">
    <header className="masthead"><span>하루 관리</span><h1>{tab}</h1></header>
    <main>{tab === "할 일" && <Todos today={today} />}{tab === "약" && <Medications today={today} />}{tab === "설정" && <Settings />}</main>
    <nav aria-label="주 메뉴">{tabs.map(item =>
      <button key={item} aria-current={item === tab ? 'page' : undefined} onClick={() => setTab(item)}>{item}</button>
    )}</nav>
  </div>
}
