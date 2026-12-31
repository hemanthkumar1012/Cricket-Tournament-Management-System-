import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";

export default function Standings({ rows, status }) {
  return (
    <section className="league-leaders">
      <div className="board-heading">
        <h2>Standings</h2>
        <Link to="/standings">
          Full table <ArrowRight size={15} />
        </Link>
      </div>
      {rows?.length ? (
        <table aria-label="Top six teams">
          <thead>
            <tr>
              <th>#</th>
              <th>Team</th>
              <th>Played</th>
              <th>Pts</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, 6).map((row, index) => (
              <tr key={row.teamId}>
                <td>{index + 1}</td>
                <th scope="row"><Link to={"/standings?side=" + row.teamId}>{row.team}</Link></th>
                <td>{row.played}</td>
                <td>{row.points}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="board-empty">{status || "Rankings appear after the first result."}</p>
      )}
    </section>
  );
}
