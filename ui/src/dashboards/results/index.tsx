import {useEffect, useState} from "react";

export default function Dashboard() {
    const [activeTab, setActiveTab] = useState("governor");


    useEffect(() => {

    }, []);

    return (
        <div className="flex flex-col w-full min-h-screen p-4 bg-gray-100 ">

            <h1> Dashboard Page</h1>
            {/* Header */}





            {/* Footer */}
            <footer className="mt-4 text-sm text-center text-gray-500">
                Last updated:
            </footer>
        </div>
    );
}
