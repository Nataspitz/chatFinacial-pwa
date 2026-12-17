import { ChatProvider } from '../../pages/Chat/ChatState'
import { AuditProvider } from '../../contexts/AuditContext'
import { useAuth } from '../../contexts/AuthContext'
import { Outlet } from 'react-router-dom'
import { Navbar } from '../Navbar/Navbar'
import { AppLayout, AppLayoutContent } from '../layouts/AppLayout/AppLayout'

export const Layout = (): JSX.Element => {
  const { user } = useAuth()
  if (!user) return <Outlet />
  return (
    <AuditProvider key={user.id} userId={user.id}>
      <ChatProvider>
        <AppLayout>
          <Navbar />
          <AppLayoutContent>
            <Outlet />
          </AppLayoutContent>
        </AppLayout>
      </ChatProvider>
    </AuditProvider>
  )
}
