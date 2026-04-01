import {Route, Routes} from "react-router-dom";



import {useAuth} from "../App";
import Dashboard from "../dashboards/results";


function NotFound() {
    return (
        <div>
            <h1>404 - Page Not Found</h1>
            <h2>or</h2>
            <h1>You are most likely not logged in</h1>
            <br />

            <a href="/">
                <button className="px-4 py-2 font-bold text-white bg-blue-500 rounded hover:bg-blue-700">
                    Go home
                </button>
            </a>
        </div>
    );
}

function SignoutComponent() {
    return (
        <div className="flex flex-col items-center justify-center w-full h-screen bg-gray-100">
            <a href="/accounts/register/">
                <button className="px-4 py-2 font-bold text-white bg-blue-500 rounded hover:bg-blue-700">
                    Register
                </button>
            </a>
        </div>
    )
}

function RoutesApp() {
    const isAuthenticated = useAuth();
    console.log(JSON.stringify(isAuthenticated, null, 2));

    return (
        <Routes>
            <Route path="/ui/" element={<Dashboard />} />


            {/* Public Routes */}

            {isAuthenticated ? (
                <>
                    {/* <Route path="/ui/dashboards/user/" element={<UserDashBoard />} /> */}
                </>
            ) : (
                <>
                    <Route path="/accounts/register/" element={<SignoutComponent />} />

                </>
            )}

            {/* 404 fallback route */}
            <Route path="*" element={<NotFound />} />
        </Routes>
    );
}

export default RoutesApp;
