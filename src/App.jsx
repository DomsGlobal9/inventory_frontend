import React, { lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { ProductProvider } from './context/ProductContext';
import { PlatformAdminProvider } from './context/PlatformAdminContext';
import AdminProtectedRoute from './components/AdminProtectedRoute';
// The signed-in frames load when they are first needed, not with the landing page a visitor opens first
// (7 Dec 2026, owner: "the website should load instantly"). The Suspense round <Routes> covers them.
const AdminConsoleLayout = lazy(() => import('./layouts/AdminConsoleLayout'));
// Every screen loads when it is first opened (3 Dec 2026, engineering audit H3: the first download was 4 MB).
const AdminLogin = lazy(() => import('./pages/admin/AdminLogin'));
const ClientsPage = lazy(() => import('./pages/admin/ClientsPage'));
const ClientOverviewPage = lazy(() => import('./pages/admin/ClientOverviewPage'));
const UsersPage = lazy(() => import('./pages/admin/UsersPage'));
const PlatformAdminsPage = lazy(() => import('./pages/admin/PlatformAdminsPage'));
const OnboardingPage = lazy(() => import('./pages/admin/OnboardingPage'));
const LeadsPage = lazy(() => import('./pages/admin/LeadsPage'));
const DayBook = lazy(() => import('./pages/DayBook'));
const SalesPage = lazy(() => import('./pages/analytics/SalesPage'));
const StockValuePage = lazy(() => import('./pages/analytics/StockValuePage'));
const StockOnHandPage = lazy(() => import('./pages/analytics/StockOnHandPage'));
const RunningLowPage = lazy(() => import('./pages/analytics/RunningLowPage'));
const Offers = lazy(() => import('./pages/Offers'));
const CounterReturn = lazy(() => import('./pages/sales/CounterReturn'));
const ReelLinks = lazy(() => import('./pages/reel-links/ReelLinks'));
const ReelLinkEdit = lazy(() => import('./pages/reel-links/ReelLinkEdit'));
const OfferDetail = lazy(() => import('./pages/OfferDetail'));
const Signup = lazy(() => import('./pages/Signup'));
const ShopHealthPage = lazy(() => import('./pages/admin/ShopHealthPage'));
const ConsoleMorePage = lazy(() => import('./pages/admin/ConsoleMorePage'));
const AuditLogPage = lazy(() => import('./pages/admin/AuditLogPage'));
const ShortLinksPage = lazy(() => import('./pages/admin/ShortLinksPage'));
const PhotoLimitsPage = lazy(() => import('./pages/admin/PhotoLimitsPage'));
const WhatsAppPage = lazy(() => import('./pages/admin/WhatsAppPage'));
const ClientErrorsPage = lazy(() => import('./pages/admin/ClientErrorsPage'));
const SupportTicketsPage = lazy(() => import('./pages/admin/SupportTicketsPage'));
const MainLayout = lazy(() => import('./layouts/MainLayout'));
const WizardLayout = lazy(() => import('./layouts/WizardLayout'));
// Not lazy: the landing page is the first thing a visitor sees, so it ships with the app and paints at once.
import LandingPage from './pages/LandingPage';
const Dashboard = lazy(() => import('./pages/Dashboard'));
const GeneralInfo = lazy(() => import('./pages/GeneralInfo'));
const Measurements = lazy(() => import('./pages/Measurements'));
const UploadPhotos = lazy(() => import('./pages/UploadPhotos'));
const ProductPreview = lazy(() => import('./pages/ProductPreview'));
const PlaceholderPage = lazy(() => import('./pages/PlaceholderPage'));
const ProductDetails = lazy(() => import('./pages/ProductDetails'));
const Products = lazy(() => import('./pages/Products'));
const AddMany = lazy(() => import('./pages/AddMany'));
const Settings = lazy(() => import('./pages/Settings'));
const StockLocationsPage = lazy(() => import('./pages/settings/StockLocationsPage'));
const InventoryOverview = lazy(() => import('./pages/InventoryOverview'));
const Transfers = lazy(() => import('./pages/Transfers'));
const InventoryLedger = lazy(() => import('./pages/InventoryLedger'));
const AlertCenter = lazy(() => import('./pages/AlertCenter'));
const AuditList = lazy(() => import('./pages/AuditList'));
const ActiveAudit = lazy(() => import('./pages/ActiveAudit'));
const SupplierDetails = lazy(() => import('./pages/SupplierDetails'));
const PurchaseOrders = lazy(() => import('./pages/PurchaseOrders'));
const PurchaseOrderDetails = lazy(() => import('./pages/PurchaseOrderDetails'));
const CreditDelivery = lazy(() => import('./pages/CreditDelivery'));
const Customers = lazy(() => import('./pages/sales/Customers'));
const CustomerDetail = lazy(() => import('./pages/sales/CustomerDetail'));
const GiftVouchers = lazy(() => import('./pages/sales/GiftVouchers'));
const SalesOrders = lazy(() => import('./pages/sales/SalesOrders'));
const SalesOrderDetail = lazy(() => import('./pages/sales/SalesOrderDetail'));
const Receipt = lazy(() => import('./pages/sales/Receipt'));
const ParcelLabel = lazy(() => import('./pages/sales/ParcelLabel'));
const ParcelLabels = lazy(() => import('./pages/sales/ParcelLabels'));
const Shipping = lazy(() => import('./pages/shipping/Shipping'));
const ShippingWallet = lazy(() => import('./pages/shipping/ShippingWallet'));
const ReturnsList = lazy(() => import('./pages/sales/ReturnsList'));
const ReturnDetail = lazy(() => import('./pages/sales/ReturnDetail'));
const Login = lazy(() => import('./pages/Login'));
const ChooseApp = lazy(() => import('./pages/ChooseApp'));
// Not lazy: a page nobody stops at must not wait for a second download.
import { Connect, Open as OpenInventory } from './pages/AppDoor';
import SupportVisit from './pages/SupportVisit';
const Unauthorized = lazy(() => import('./pages/Unauthorized'));
import ProtectedRoute from './components/ProtectedRoute';
import Guard from './components/Guard';
import NoAccess from './components/NoAccess';
import PageLoading from './components/common/PageLoading';
import { usePermission, canTakeReturn } from './hooks/usePermission';
import { noAccessTitle, noAccessMessage } from './lib/permissionText';
const WhereIsIt = lazy(() => import('./pages/shelves/WhereIsIt'));
const PutAway = lazy(() => import('./pages/shelves/PutAway'));
const MoveStock = lazy(() => import('./pages/shelves/MoveStock'));
const ShelfIssues = lazy(() => import('./pages/shelves/ShelfIssues'));
const RackSetup = lazy(() => import('./pages/shelves/RackSetup'));
const ShelfLabels = lazy(() => import('./pages/shelves/ShelfLabels'));
const PickList = lazy(() => import('./pages/shelves/PickList'));
const ShelfCount = lazy(() => import('./pages/shelves/ShelfCount'));
const FillShelves = lazy(() => import('./pages/shelves/FillShelves'));
const RackMap = lazy(() => import('./pages/shelves/RackMap'));
const RefillFloor = lazy(() => import('./pages/shelves/RefillFloor'));

// The Help Center is public and loads on its own, so the app never downloads the guide.
const HelpLayout = lazy(() => import('./pages/help/HelpLayout'));
const HelpHome = lazy(() => import('./pages/help/HelpHome'));
const HelpArticle = lazy(() => import('./pages/help/HelpArticle'));

// Taking a return is "counter, or create with complete" -- an OR of an AND, which Guard's props do not say.
function TakeReturnGuard({ children }) {
  const { can } = usePermission();
  if (canTakeReturn(can)) return children;
  return <NoAccess variant="page" title={noAccessTitle('take returns')} message={noAccessMessage('return:counter')} />;
}

function App() {
  return (
    <HelmetProvider>
      <ProductProvider>
        <Router>
          <Suspense fallback={<PageLoading />}>
          <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<Login />} />
          {/* One sign-in for Inventory and CRM (PLAN-one-login.md): choosing an app, and the two doors between them. */}
          <Route path="/apps" element={<ChooseApp />} />
          <Route path="/connect" element={<Connect />} />
          <Route path="/open" element={<OpenInventory />} />
          <Route path="/support-visit" element={<SupportVisit />} />
          {/* Public. Records a signup enquiry as a lead -- it creates no account and no
              workspace, so it sits outside every auth boundary by design. */}
          <Route path="/signup" element={<Signup />} />
          {/* What's new was removed (25 Nov 2026, the owner): an old link lands on the home page. */}
          <Route path="/whats-new" element={<Navigate to="/" replace />} />

          {/* Public user guide: anyone can read it, signed in or not. */}
          <Route path="/help" element={<Suspense fallback={null}><HelpLayout /></Suspense>}>
            <Route index element={<Suspense fallback={null}><HelpHome /></Suspense>} />
            <Route path=":section/:slug" element={<Suspense fallback={null}><HelpArticle /></Suspense>} />
            <Route path="*" element={<Suspense fallback={null}><HelpArticle /></Suspense>} />
          </Route>

        {/* Platform Admin console: entirely separate auth realm (its own cookie, its own
            login), scoped under its own PlatformAdminProvider so normal client sessions
            never pay for an unused /auth/admin/session check on every page load. */}
        <Route element={<PlatformAdminProvider><Outlet /></PlatformAdminProvider>}>
          <Route path="/platformconsole/login" element={<AdminLogin />} />
          <Route path="/platformconsole" element={<AdminProtectedRoute />}>
            <Route element={<AdminConsoleLayout />}>
              <Route index element={<Navigate to="/platformconsole/clients" replace />} />
              <Route path="clients" element={<ClientsPage />} />
              <Route path="clients/:clientId" element={<ClientOverviewPage />} />
              <Route path="users" element={<UsersPage />} />
              <Route path="leads" element={<LeadsPage />} />
              <Route path="onboarding" element={<OnboardingPage />} />
              <Route path="health" element={<ShopHealthPage />} />
              <Route path="offers-health" element={<Navigate to="/platformconsole/health?tab=offers" replace />} />
              <Route path="till-health" element={<Navigate to="/platformconsole/health?tab=tills" replace />} />
              <Route path="errors" element={<ClientErrorsPage />} />
              <Route path="more" element={<ConsoleMorePage />} />
              <Route path="support" element={<SupportTicketsPage />} />
              <Route path="short-links" element={<ShortLinksPage />} />
              <Route path="photo-limits" element={<PhotoLimitsPage />} />
              <Route path="whatsapp" element={<WhatsAppPage />} />
              <Route path="audit-log" element={<AuditLogPage />} />
              <Route path="platform-admins" element={<PlatformAdminsPage />} />
            </Route>
          </Route>
        </Route>

        {/* Every business route below carries the permission its backend route enforces.
            None of them did: the sidebar hid the links and the API refused the data, so a
            bookmark or a colleague's link rendered the page anyway with the contents missing --
            Purchase Orders told a salesperson "No purchase orders found", which is not a
            refusal but a false statement about the shop.

            /settings is deliberately open: it holds a person's own profile and password, so
            somebody with no permissions at all still has somewhere to be. */}
        <Route element={<ProtectedRoute />}>
        {/* Outside the app's frame: a receipt is printed on its own, with nothing around it. */}
        <Route path="/orders/:id/receipt" element={<Guard permission="sales_order:view"><Receipt /></Guard>} />
        {/* A parcel's label, and many at once (Orders -> tick -> Print address slips), printed on their own (9 Dec). */}
        <Route path="/dispatches/:id/label" element={<Guard permission="sales_order:view"><ParcelLabel /></Guard>} />
        <Route path="/labels/print" element={<Guard permission="sales_order:view"><ParcelLabels /></Guard>} />
        {/* Shelf labels print on their own too. */}
        <Route path="/shelves/labels" element={<Guard permission="shelf:manage" what="print shelf labels"><ShelfLabels /></Guard>} />
        <Route element={<MainLayout />}>
          <Route path="/unauthorized" element={<Unauthorized />} />
          <Route path="/dashboard" element={<Guard permission="dashboard:view"><Dashboard /></Guard>} />
          
          <Route path="/add" element={<Guard permission="product:create" what="add products"><WizardLayout title="Add product" subtitle="Say what it is, set its price and stock, then add photos." /></Guard>}>
            {/* Without this, a bare /add matched the layout with no child to fill its
                outlet: the wizard chrome rendered with an empty body and no way forward.
                Reachable by refreshing or bookmarking on /add, since the "Add Product"
                button navigates straight to /add/general and hides the gap. */}
            <Route index element={<Navigate to="/add/general" replace />} />
            <Route path="general" element={<GeneralInfo />} />
            <Route path="measurements" element={<Measurements />} />
          </Route>
          
          <Route path="/add" element={<Guard permission="product:create" what="add products"><WizardLayout title="Add product" subtitle="Say what it is, set its price and stock, then add photos." /></Guard>}>
             <Route path="upload" element={<UploadPhotos />} />
          </Route>

          {/* Also the editor for an existing product, so either permission opens it. */}
          <Route path="/preview" element={<Guard anyOf={['product:create', 'product:update']} what="add or edit products">
            <div className="page-scroll pv-page">
              <ProductPreview />
            </div>
          </Guard>} />
          
          {/* Add many products: photos, a quick table, then all at once (2 Dec 2026). */}
          <Route path="/products/add-many" element={<Guard permission="product:create" what="add products"><AddMany /></Guard>} />
          <Route path="/products/:id" element={<Guard permission="product:view"><ProductDetails /></Guard>} />
          <Route path="/products" element={<Guard permission="product:view"><Products /></Guard>} />
          <Route path="/orders" element={<Guard permission="sales_order:view"><SalesOrders /></Guard>} />
          {/* New sale moved to the ScaleEzy POS till (6 Oct 2026). Old bookmarks land on Orders. */}
          <Route path="/orders/new-sale" element={<Navigate to="/orders" replace />} />
          <Route path="/orders/:id" element={<Guard permission="sales_order:view"><SalesOrderDetail /></Guard>} />
          <Route path="/logistics" element={<Guard permission="dispatch:create" what="send parcels"><Shipping /></Guard>} />
          <Route path="/logistics/wallet" element={<Guard permission="shipping:wallet_view" what="see the shipping wallet"><ShippingWallet /></Guard>} />
          <Route path="/returns" element={<Guard permission="return:view"><ReturnsList /></Guard>} />
          <Route path="/returns/new" element={<Guard permission="return:view"><TakeReturnGuard><CounterReturn /></TakeReturnGuard></Guard>} />
          <Route path="/returns/:id" element={<Guard permission="return:view"><ReturnDetail /></Guard>} />
          <Route path="/inventory/alerts" element={<Guard permission="inventory:view"><AlertCenter /></Guard>} />
          <Route path="/inventory/audits" element={<Guard permission="stock_count:view" what="work with stock counts"><AuditList /></Guard>} />
          <Route path="/inventory/audits/:id" element={<Guard permission="stock_count:view" what="work with stock counts"><ActiveAudit /></Guard>} />
          <Route path="/inventory/suppliers" element={<Guard permission="supplier:view"><PurchaseOrders /></Guard>} />
          <Route path="/inventory/suppliers/:id" element={<Guard permission="supplier:view"><SupplierDetails /></Guard>} />
          {/* Suppliers on credit (sale or return): the list is a tab of PurchaseOrders, like /inventory/suppliers. */}
          <Route path="/inventory/credit-deliveries" element={<Guard permission="supplier:view"><PurchaseOrders /></Guard>} />
          <Route path="/inventory/credit-deliveries/:id" element={<Guard permission="supplier:view"><CreditDelivery /></Guard>} />
          <Route path="/inventory/purchase-orders" element={<Guard permission="purchase_order:view"><PurchaseOrders /></Guard>} />
          {/* Rendered by PurchaseOrders, which picks its tab from the path -- same pattern
              as /inventory/suppliers. */}
          <Route path="/inventory/reorder" element={<Guard allOf={['purchase_order:view', 'inventory:view']}><PurchaseOrders /></Guard>} />
          <Route path="/inventory/purchase-orders/:id" element={<Guard permission="purchase_order:view"><PurchaseOrderDetails /></Guard>} />
          {/* The same page in its "new" mode; a literal path outranks :id. */}
          <Route path="/inventory/purchase-orders/new" element={<Guard allOf={['purchase_order:view', 'purchase_order:create']} what="raise purchase orders"><PurchaseOrderDetails /></Guard>} />
          <Route path="/inventory/ledger" element={<Guard permission="inventory:view"><InventoryLedger /></Guard>} />
          {/* Moving stock is the Move stock box on Inventory now (24 Oct); old links and bookmarks open it there. */}
          <Route path="/inventory/transfers" element={<Guard permission="inventory:view"><Transfers /></Guard>} />
          <Route path="/inventory" element={<Guard permission="inventory:view"><InventoryOverview /></Guard>} />
          <Route path="/shelves" element={<Guard permission="shelf:view" what="look up where an item is"><WhereIsIt /></Guard>} />
          <Route path="/shelves/put-away" element={<Guard permission="shelf:putaway" what="put stock away"><PutAway /></Guard>} />
          <Route path="/shelves/move" element={<Guard permission="shelf:putaway" what="move stock between shelves"><MoveStock /></Guard>} />
          <Route path="/shelves/issues" element={<Guard permission="shelf:view" what="see shelf issues"><ShelfIssues /></Guard>} />
          <Route path="/shelves/refill" element={<Guard permission="shelf:putaway" what="refill the shop floor"><RefillFloor /></Guard>} />
          <Route path="/shelves/pick" element={<Guard permission="shelf:putaway" what="pick orders"><PickList /></Guard>} />
          <Route path="/shelves/count" element={<Guard permission="shelf:putaway" what="count shelves"><ShelfCount /></Guard>} />
          <Route path="/shelves/fill" element={<Guard permission="shelf:putaway" what="fill shelves"><FillShelves /></Guard>} />
          <Route path="/shelves/map" element={<Guard permission="shelf:view" what="see the shelf map"><RackMap /></Guard>} />
          <Route path="/shelves/setup" element={<Guard permission="shelf:manage" what="set up racks and shelves"><RackSetup /></Guard>} />
          {/* The day book now lives inside Settings. This route is kept so links and
              bookmarks that already point at it still land on the day book itself. */}
          <Route path="/offers" element={<Guard permission="offer:view"><Offers /></Guard>} />
          <Route path="/offers/:id" element={<Guard permission="offer:view"><OfferDetail /></Guard>} />
          <Route path="/reel-links" element={<Guard permission="reel_link:view"><ReelLinks /></Guard>} />
          <Route path="/reel-links/new" element={<Guard permission="reel_link:manage"><ReelLinkEdit /></Guard>} />
          <Route path="/reel-links/:id" element={<Guard permission="reel_link:view"><ReelLinkEdit /></Guard>} />
          <Route path="/reports/daybook" element={<Guard permission="report:financial"><DayBook /></Guard>} />
          {/* The full pages behind the dashboard cards: only the owner, until the owner gives them to a role. */}
          <Route path="/analytics/sales" element={<Guard permission="analytics:sales" what="view the Sales report"><SalesPage /></Guard>} />
          <Route path="/analytics/stock-value" element={<Guard permission="analytics:stock_value" what="view stock value by store"><StockValuePage /></Guard>} />
          <Route path="/analytics/stock" element={<Guard permission="analytics:stock" what="view stock by store"><StockOnHandPage /></Guard>} />
          <Route path="/analytics/running-low" element={<Guard permission="analytics:stock" what="view the low stock report"><RunningLowPage /></Guard>} />
          <Route path="/customers" element={<Guard permission="customer:view"><Customers /></Guard>} />
          {/* The Customer card and Door QR moved to ScaleEzy CRM's Shop floor (12 Nov 2026); old links land on Customers. */}
          <Route path="/customers/card" element={<Navigate to="/customers" replace />} />
              <Route path="/customers/door-qr" element={<Navigate to="/customers" replace />} />
              <Route path="/customers/gift-vouchers" element={<Guard permission="voucher:view"><GiftVouchers /></Guard>} />
              <Route path="/customers/:id" element={<Guard permission="customer:view"><CustomerDetail /></Guard>} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/settings/locations" element={<Guard permission="admin:locations" what="set up stores and godowns"><StockLocationsPage /></Guard>} />

          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Route>
        </Route>
      </Routes>
          </Suspense>
    </Router>
    </ProductProvider>
    </HelmetProvider>
  );
}

export default App;
